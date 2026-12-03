shader_type spatial;
// Cream plaster wall with a baked-in warm gradient: a golden spill around the
// window and a soft warm falloff toward the ceiling, so the wall is never one
// flat colour. World-space so every wall box shares the same gradient.
render_mode diffuse_lambert, specular_disabled;

uniform vec4 albedo : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform sampler2D tex : source_color, filter_linear_mipmap, repeat_enable;
uniform float tex_scale = 0.45;

uniform vec3 spill_pos = vec3(-1.05, 1.9, -3.35);
uniform float spill_radius = 3.1;
uniform float spill_strength = 0.50;
uniform vec4 spill_color : source_color = vec4(1.0, 0.84, 0.58, 1.0);

uniform float top_start = 1.85;
uniform float top_end = 3.25;
uniform float top_strength = 0.32;
uniform vec4 top_tint : source_color = vec4(0.70, 0.56, 0.42, 1.0);

void fragment() {
	vec3 t = texture(tex, UV * tex_scale).rgb;
	vec3 c = albedo.rgb * t;
	vec3 wp = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float d = distance(wp, spill_pos);
	float sp = 1.0 - smoothstep(0.0, spill_radius, d);
	c = mix(c, c * spill_color.rgb * 1.12, sp * spill_strength);
	float g = smoothstep(top_start, top_end, wp.y);
	c = mix(c, c * top_tint.rgb, g * top_strength);
	ALBEDO = c;
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
}

void light() {
	float ndl = dot(normalize(NORMAL), normalize(LIGHT));
	float band = smoothstep(-0.20, 0.02, ndl) * 0.48 + smoothstep(0.34, 0.50, ndl) * 0.52;
	band = max(band, 0.0);
	float soft = smoothstep(0.15, 0.85, ATTENUATION);
	DIFFUSE_LIGHT += LIGHT_COLOR * mix(ATTENUATION, soft, 0.85) * band;
}
