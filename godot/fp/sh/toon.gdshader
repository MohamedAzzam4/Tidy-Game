shader_type spatial;
render_mode diffuse_lambert, specular_disabled;

uniform vec4 albedo : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform sampler2D tex : source_color, filter_linear_mipmap, repeat_enable;
uniform bool use_tex = false;
uniform bool use_instance_color = false;
uniform bool alpha_scissor = false;
uniform float tex_scale = 1.0;
uniform float shade_floor = 0.0;
uniform vec4 emission_color : source_color = vec4(0.0, 0.0, 0.0, 1.0);
uniform float emission_strength = 0.0;
uniform bool unlit = false;
uniform float ambient_floor = 0.22;

void fragment() {
	vec4 t = vec4(1.0);
	if (use_tex) {
		t = texture(tex, UV * tex_scale);
		if (alpha_scissor && t.a < 0.5) {
			discard;
		}
	}
	vec3 c = albedo.rgb * t.rgb;
	if (use_instance_color) {
		c *= COLOR.rgb;
	}
	ALBEDO = c;
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
	// ambient floor: surfaces facing away from the sun used to render pure black
	EMISSION = emission_color.rgb * emission_strength + c * ambient_floor;
	if (unlit) {
		// sky / glow panels: show the drawn texture as-is, never lit or blown out by the sun
		ALBEDO = vec3(0.0);
		EMISSION = c * max(emission_strength, 0.001);
	}
}

void light() {
	float ndl = dot(normalize(NORMAL), normalize(LIGHT));
	float band = smoothstep(-0.20, 0.02, ndl) * 0.48 + smoothstep(0.34, 0.50, ndl) * 0.52;
	band = max(band, shade_floor);
	// soft shadow edge: the shadow map's blur only shows if attenuation is not
	// multiplied in raw, so ease it through a wide smoothstep.
	float soft = smoothstep(0.15, 0.85, ATTENUATION);
	DIFFUSE_LIGHT += LIGHT_COLOR * mix(ATTENUATION, soft, 0.85) * band;
}
