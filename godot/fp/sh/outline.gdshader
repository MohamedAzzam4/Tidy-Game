shader_type spatial;
render_mode unshaded, cull_front, shadows_disabled;

uniform vec4 color : source_color = vec4(0.16, 0.09, 0.07, 1.0);
uniform float width = 1.0;

void vertex() {
	vec4 view = MODELVIEW_MATRIX * vec4(VERTEX, 1.0);
	float dist = max(-view.z, 0.25);
	VERTEX += NORMAL * width * 0.0018 * dist;
}

void fragment() {
	ALBEDO = color.rgb;
}
