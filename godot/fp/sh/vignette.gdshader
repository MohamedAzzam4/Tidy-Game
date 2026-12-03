shader_type canvas_item;
render_mode blend_mul;
uniform float strength = 0.30;
uniform float grain = 0.05;
uniform sampler2D paper_tex : filter_linear, repeat_enable;
void fragment() {
	vec2 uv = SCREEN_UV - vec2(0.5);
	float d = length(uv * vec2(1.0, 0.92)) * 1.42;
	float v = smoothstep(0.55, 1.0, d);
	float g = (dot(texture(paper_tex, SCREEN_UV * vec2(3.0, 1.9)).rgb, vec3(0.3333)) - 0.5) * grain;
	vec3 vig = vec3(1.0 - v * strength);
	COLOR = vec4(vig * (1.0 + g), 1.0);
}
