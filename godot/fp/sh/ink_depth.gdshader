shader_type spatial;
// Depth-aware ink: runs as a full-screen quad in front of the camera so it can
// read the depth buffer (a CanvasLayer pass cannot). Draws the line only where
// geometry actually changes depth, so wood grain and texture detail never ink.
render_mode unshaded, blend_mix, depth_draw_never, depth_test_disabled, cull_disabled, fog_disabled, shadows_disabled;

uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;

uniform vec4 ink : source_color = vec4(0.0252, 0.0110, 0.0075, 1.0);
uniform float thickness = 1.30;
uniform float depth_low = 0.020;
uniform float depth_high = 0.100;
uniform float lum_weight = 0.22;
uniform float strength = 0.74;
uniform float saturation = 1.10;
uniform float contrast = 1.14;
// ink is invisible on a very dark pixel anyway, and letting it fill there turns
// shadowed corners into solid black blocks
uniform float lum_gate_lo = 0.02;
uniform float lum_gate_hi = 0.26;

float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float view_depth(vec2 uv) {
	// raw depth: non-linear but monotonic, and a second difference on it still
	// spikes exactly at silhouette edges
	return texture(depth_tex, uv).r;
}

void fragment() {
	vec2 px = fwidth(SCREEN_UV) * thickness;
	float dz = view_depth(SCREEN_UV);

	// second difference of view depth: zero on any flat surface, large on a
	// silhouette edge. Normalised by depth so far edges keep the same weight.
	float dl = view_depth(SCREEN_UV - vec2(px.x, 0.0));
	float dr = view_depth(SCREEN_UV + vec2(px.x, 0.0));
	float du = view_depth(SCREEN_UV - vec2(0.0, px.y));
	float dd = view_depth(SCREEN_UV + vec2(0.0, px.y));
	float lap = abs(dl + dr - 2.0 * dz) + abs(du + dd - 2.0 * dz);
	float edge = lap / max(dz, 0.001);

	float lx = lum(texture(screen_tex, SCREEN_UV + vec2(px.x, 0.0)).rgb)
		- lum(texture(screen_tex, SCREEN_UV - vec2(px.x, 0.0)).rgb);
	float ly = lum(texture(screen_tex, SCREEN_UV + vec2(0.0, px.y)).rgb)
		- lum(texture(screen_tex, SCREEN_UV - vec2(0.0, px.y)).rgb);
	float lgrad = length(vec2(lx, ly));

	float e = smoothstep(depth_low, depth_high, edge);
	e = max(e, smoothstep(0.16, 0.42, lgrad) * lum_weight);

	ALBEDO = ink.rgb;
	float base_lum = lum(texture(screen_tex, SCREEN_UV).rgb);
	float gate = smoothstep(lum_gate_lo, lum_gate_hi, base_lum);
	ALPHA = clamp(e * strength, 0.0, 1.0) * mix(0.25, 1.0, gate);
}
