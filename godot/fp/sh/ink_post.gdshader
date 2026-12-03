shader_type canvas_item;
// Screen-space ink: one even dark line wherever the picture changes tone,
// so every object gets the same weight, near or far, with no hull gaps.

uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
uniform vec4 ink : source_color = vec4(0.29, 0.165, 0.102, 1.0);
uniform float thickness = 1.15;
uniform float strength = 0.82;
uniform float low = 0.062;
uniform float high = 0.165;
uniform float gamma_fix = 1.0;
uniform float saturation = 1.02;
uniform float contrast = 1.08;

uniform float busy_fade = 1.0;   // how hard to drop ink where the picture is dense
uniform float busy_radius = 3.5; // in pixels


float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void fragment() {
	vec2 px = SCREEN_PIXEL_SIZE * thickness;
	vec3 c = texture(screen_tex, SCREEN_UV).rgb;
	c = pow(c, vec3(1.0 / (2.2 * gamma_fix)));
	float lx = lum(texture(screen_tex, SCREEN_UV + vec2(px.x, 0.0)).rgb)
		- lum(texture(screen_tex, SCREEN_UV - vec2(px.x, 0.0)).rgb);
	float ly = lum(texture(screen_tex, SCREEN_UV + vec2(0.0, px.y)).rgb)
		- lum(texture(screen_tex, SCREEN_UV - vec2(0.0, px.y)).rgb);
	c = mix(vec3(lum(c)), c, saturation);
	c = (c - vec3(0.5)) * contrast + vec3(0.5);
	c = clamp(c, vec3(0.0), vec3(1.0));
	// Local variance: where lots of small parts sit together (distant tape
	// piles) the picture is busy, and drawing a line on every seam turns into
	// noise. Fade the ink out there, keep it on big calm surfaces.
	float r = busy_radius;
	float sum = 0.0;
	float sum2 = 0.0;
	for (int i = 0; i < 8; i++) {
		float a = float(i) * 0.7853982;
		float l = lum(texture(screen_tex, SCREEN_UV + vec2(cos(a), sin(a)) * px * r).rgb);
		sum += l;
		sum2 += l * l;
	}
	float mean = sum / 8.0;
	float variance = max(sum2 / 8.0 - mean * mean, 0.0);
	float busy = smoothstep(0.0015, 0.0075, variance);
	float e = smoothstep(low, high, length(vec2(lx, ly))) * (1.0 - busy_fade * busy);
	COLOR = vec4(mix(c, ink.rgb, e * strength), 1.0);
}
