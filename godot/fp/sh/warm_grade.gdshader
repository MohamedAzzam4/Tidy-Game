shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled;

uniform vec4 warm : source_color = vec4(1.0, 0.78, 0.52, 1.0);
uniform float strength : hint_range(0.0, 1.0) = 0.55;

void fragment() {
	// strongest at the top of the quad, fading to nothing at the bottom
	float t = clamp(1.0 - UV.y, 0.0, 1.0);
	ALBEDO = warm.rgb;
	ALPHA = warm.a * strength * pow(t, 0.85);
}
