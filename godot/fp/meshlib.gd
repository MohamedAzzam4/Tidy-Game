class_name MeshLib
extends RefCounted
## Simple primitives with sane UV density so drawn textures tile at a constant scale.

static func box(size: Vector3, uv_per_m := 1.0, tint := Color.WHITE) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var h := size * 0.5
	var faces := [
		[Vector3(0, 0, 1), Vector3(1, 0, 0), Vector3(0, 1, 0)],
		[Vector3(0, 0, -1), Vector3(-1, 0, 0), Vector3(0, 1, 0)],
		[Vector3(1, 0, 0), Vector3(0, 0, -1), Vector3(0, 1, 0)],
		[Vector3(-1, 0, 0), Vector3(0, 0, 1), Vector3(0, 1, 0)],
		[Vector3(0, 1, 0), Vector3(1, 0, 0), Vector3(0, 0, -1)],
		[Vector3(0, -1, 0), Vector3(1, 0, 0), Vector3(0, 0, 1)],
	]
	for f in faces:
		var n: Vector3 = f[0]
		var u: Vector3 = f[1]
		var v: Vector3 = f[2]
		var c := n * Vector3(h.x, h.y, h.z)
		var hu := u * Vector3(h.x, h.y, h.z)
		var hv := v * Vector3(h.x, h.y, h.z)
		var p00 := c - hu - hv
		var p10 := c + hu - hv
		var p11 := c + hu + hv
		var p01 := c - hu + hv
		var uv00 := Vector2(p00.dot(u), p00.dot(v)) * uv_per_m
		var uv10 := Vector2(p10.dot(u), p10.dot(v)) * uv_per_m
		var uv11 := Vector2(p11.dot(u), p11.dot(v)) * uv_per_m
		var uv01 := Vector2(p01.dot(u), p01.dot(v)) * uv_per_m
		_quad(st, p00, p10, p11, p01, n, uv00, uv10, uv11, uv01, tint)
	return st.commit()


static func _quad(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3,
		ua: Vector2, ub: Vector2, uc: Vector2, ud: Vector2, tint := Color.WHITE) -> void:
	# keep winding consistent with the intended outward normal, or back-face culling hides the face
	if (b - a).cross(c - a).dot(n) > 0.0:
		var tb := b
		var tub := ub
		b = d
		ub = ud
		d = tb
		ud = tub
	st.set_normal(n); st.set_color(tint); st.set_uv(ua); st.add_vertex(a)
	st.set_normal(n); st.set_color(tint); st.set_uv(ub); st.add_vertex(b)
	st.set_normal(n); st.set_color(tint); st.set_uv(uc); st.add_vertex(c)
	st.set_normal(n); st.set_color(tint); st.set_uv(ua); st.add_vertex(a)
	st.set_normal(n); st.set_color(tint); st.set_uv(uc); st.add_vertex(c)
	st.set_normal(n); st.set_color(tint); st.set_uv(ud); st.add_vertex(d)


static func rounded_rect(w: float, d: float, r: float, segs := 4) -> PackedVector2Array:
	var pts := PackedVector2Array()
	var hw := w * 0.5 - r
	var hd := d * 0.5 - r
	var corners := [Vector2(hw, hd), Vector2(-hw, hd), Vector2(-hw, -hd), Vector2(hw, -hd)]
	var starts := [0.0, PI * 0.5, PI, PI * 1.5]
	for ci in 4:
		var c: Vector2 = corners[ci]
		for s in segs + 1:
			var ang: float = starts[ci] + (PI * 0.5) * float(s) / float(segs)
			pts.append(c + Vector2(cos(ang), sin(ang)) * r)
	return pts


## Rounded box built by extruding a rounded rectangle along Y. UVs in metres.
static func rounded_box(w: float, h: float, d: float, r: float, uv_per_m := 1.0, segs := 3) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var pts := rounded_rect(w, d, min(r, min(w, d) * 0.45), segs)
	var n := pts.size()
	var top := Vector3(0, h * 0.5, 0)
	var bot := Vector3(0, -h * 0.5, 0)
	var perimeter := 0.0
	var us: Array[float] = []
	for i in n:
		us.append(perimeter)
		perimeter += pts[i].distance_to(pts[(i + 1) % n])
	# side wall
	for i in n:
		var p0 := pts[i]
		var p1 := pts[(i + 1) % n]
		var edge := p1 - p0
		var nrm := Vector3(edge.y, 0, -edge.x).normalized()
		var a := Vector3(p0.x, h * 0.5, p0.y)
		var b := Vector3(p1.x, h * 0.5, p1.y)
		var c := Vector3(p1.x, -h * 0.5, p1.y)
		var e := Vector3(p0.x, -h * 0.5, p0.y)
		var u0 := us[i] * uv_per_m
		var u1 := (us[i] + p0.distance_to(p1)) * uv_per_m
		var v1 := h * uv_per_m
		st.set_normal(nrm); st.set_uv(Vector2(u0, 0)); st.add_vertex(a)
		st.set_normal(nrm); st.set_uv(Vector2(u1, v1)); st.add_vertex(c)
		st.set_normal(nrm); st.set_uv(Vector2(u1, 0)); st.add_vertex(b)
		st.set_normal(nrm); st.set_uv(Vector2(u0, 0)); st.add_vertex(a)
		st.set_normal(nrm); st.set_uv(Vector2(u0, v1)); st.add_vertex(e)
		st.set_normal(nrm); st.set_uv(Vector2(u1, v1)); st.add_vertex(c)
	# caps (fan from centre)
	for i in n:
		var p0 := pts[i]
		var p1 := pts[(i + 1) % n]
		var up := Vector3(0, 1, 0)
		var a := top + Vector3(p0.x, 0, p0.y)
		var b := top + Vector3(p1.x, 0, p1.y)
		var c := top
		st.set_normal(up); st.set_uv(Vector2(a.x, a.z) * uv_per_m); st.add_vertex(a)
		st.set_normal(up); st.set_uv(Vector2(b.x, b.z) * uv_per_m); st.add_vertex(b)
		st.set_normal(up); st.set_uv(Vector2(c.x, c.z) * uv_per_m); st.add_vertex(c)
		var dn := Vector3(0, -1, 0)
		var a2 := bot + Vector3(p0.x, 0, p0.y)
		var b2 := bot + Vector3(p1.x, 0, p1.y)
		var c2 := bot
		st.set_normal(dn); st.set_uv(Vector2(a2.x, a2.z) * uv_per_m); st.add_vertex(b2)
		st.set_normal(dn); st.set_uv(Vector2(a2.x, a2.z) * uv_per_m); st.add_vertex(a2)
		st.set_normal(dn); st.set_uv(Vector2(c2.x, c2.z) * uv_per_m); st.add_vertex(c2)
	return st.commit()


static func quad(size: Vector2, uv := true) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var hw := size.x * 0.5
	var hh := size.y * 0.5
	var n := Vector3(0, 1, 0)
	var a := Vector3(-hw, 0, hh)
	var b := Vector3(hw, 0, hh)
	var c := Vector3(hw, 0, -hh)
	var d := Vector3(-hw, 0, -hh)
	st.set_normal(n); st.set_uv(Vector2(0, 0)); st.add_vertex(a)
	st.set_normal(n); st.set_uv(Vector2(1, 0)); st.add_vertex(b)
	st.set_normal(n); st.set_uv(Vector2(1, 1)); st.add_vertex(c)
	st.set_normal(n); st.set_uv(Vector2(0, 0)); st.add_vertex(a)
	st.set_normal(n); st.set_uv(Vector2(1, 1)); st.add_vertex(c)
	st.set_normal(n); st.set_uv(Vector2(0, 1)); st.add_vertex(d)
	return st.commit()


static func plane(size: Vector2) -> ArrayMesh:
	## Vertical quad in the XY plane, front face toward +Z.
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var hw := size.x * 0.5
	var hh := size.y * 0.5
	var n := Vector3(0, 0, 1)
	_quad(st, Vector3(-hw, -hh, 0), Vector3(hw, -hh, 0), Vector3(hw, hh, 0), Vector3(-hw, hh, 0), n,
		Vector2(0, 1), Vector2(1, 1), Vector2(1, 0), Vector2(0, 0))
	return st.commit()


static func cylinder(radius: float, height: float, segs := 16, uv_per_m := 1.0) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in segs:
		var a0 := TAU * float(i) / float(segs)
		var a1 := TAU * float(i + 1) / float(segs)
		var p0 := Vector3(cos(a0) * radius, -height * 0.5, sin(a0) * radius)
		var p1 := Vector3(cos(a1) * radius, -height * 0.5, sin(a1) * radius)
		var p2 := Vector3(cos(a1) * radius, height * 0.5, sin(a1) * radius)
		var p3 := Vector3(cos(a0) * radius, height * 0.5, sin(a0) * radius)
		var nrm := Vector3(cos((a0 + a1) * 0.5), 0, sin((a0 + a1) * 0.5))
		st.set_normal(nrm); st.set_uv(Vector2(float(i) / segs * TAU * radius * uv_per_m, 0)); st.add_vertex(p0)
		st.set_normal(nrm); st.set_uv(Vector2(float(i + 1) / segs * TAU * radius * uv_per_m, 0)); st.add_vertex(p1)
		st.set_normal(nrm); st.set_uv(Vector2(float(i + 1) / segs * TAU * radius * uv_per_m, height * uv_per_m)); st.add_vertex(p2)
		st.set_normal(nrm); st.set_uv(Vector2(float(i) / segs * TAU * radius * uv_per_m, 0)); st.add_vertex(p0)
		st.set_normal(nrm); st.set_uv(Vector2(float(i + 1) / segs * TAU * radius * uv_per_m, height * uv_per_m)); st.add_vertex(p2)
		st.set_normal(nrm); st.set_uv(Vector2(float(i) / segs * TAU * radius * uv_per_m, height * uv_per_m)); st.add_vertex(p3)
	# caps: without these a cylinder is an open tube, and you see straight
	# through it (that is what made seats, clocks and pots look painted-on)
	for cap in [1.0, -1.0]:
		var cy: float = height * 0.5 * cap
		var cn := Vector3(0.0, cap, 0.0)
		for i in segs:
			var b0 := TAU * float(i) / float(segs)
			var b1 := TAU * float(i + 1) / float(segs)
			var q0 := Vector3(cos(b0) * radius, cy, sin(b0) * radius)
			var q1 := Vector3(cos(b1) * radius, cy, sin(b1) * radius)
			var centre := Vector3(0.0, cy, 0.0)
			if cap > 0.0:
				st.set_normal(cn); st.set_uv(Vector2(0.5, 0.5)); st.add_vertex(centre)
				st.set_normal(cn); st.set_uv(Vector2(0.5 + cos(b0) * 0.5, 0.5 + sin(b0) * 0.5)); st.add_vertex(q0)
				st.set_normal(cn); st.set_uv(Vector2(0.5 + cos(b1) * 0.5, 0.5 + sin(b1) * 0.5)); st.add_vertex(q1)
			else:
				st.set_normal(cn); st.set_uv(Vector2(0.5, 0.5)); st.add_vertex(centre)
				st.set_normal(cn); st.set_uv(Vector2(0.5 + cos(b1) * 0.5, 0.5 + sin(b1) * 0.5)); st.add_vertex(q1)
				st.set_normal(cn); st.set_uv(Vector2(0.5 + cos(b0) * 0.5, 0.5 + sin(b0) * 0.5)); st.add_vertex(q0)
	return st.commit()


static func cone(r_bottom: float, r_top: float, height: float, segs := 20, uv_per_m := 1.0) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in segs:
		var a0 := TAU * float(i) / float(segs)
		var a1 := TAU * float(i + 1) / float(segs)
		var b0 := Vector3(cos(a0) * r_bottom, -height * 0.5, sin(a0) * r_bottom)
		var b1 := Vector3(cos(a1) * r_bottom, -height * 0.5, sin(a1) * r_bottom)
		var t1 := Vector3(cos(a1) * r_top, height * 0.5, sin(a1) * r_top)
		var t0 := Vector3(cos(a0) * r_top, height * 0.5, sin(a0) * r_top)
		var slope: float = (r_bottom - r_top) / maxf(height, 0.001)
		var nrm := Vector3(cos((a0 + a1) * 0.5), slope, sin((a0 + a1) * 0.5)).normalized()
		st.set_normal(nrm); st.set_uv(Vector2(float(i) / segs, 0)); st.add_vertex(b0)
		st.set_normal(nrm); st.set_uv(Vector2(float(i + 1) / segs, 0)); st.add_vertex(b1)
		st.set_normal(nrm); st.set_uv(Vector2(float(i + 1) / segs, 1)); st.add_vertex(t1)
		st.set_normal(nrm); st.set_uv(Vector2(float(i) / segs, 0)); st.add_vertex(b0)
		st.set_normal(nrm); st.set_uv(Vector2(float(i + 1) / segs, 1)); st.add_vertex(t1)
		st.set_normal(nrm); st.set_uv(Vector2(float(i) / segs, 1)); st.add_vertex(t0)
	return st.commit()


## Rounded box split into two surfaces: 0 = sides + bottom, 1 = top face (own UVs for a printed label).
static func rounded_box_split(w: float, h: float, d: float, r: float, uv_per_m := 1.0, segs := 3) -> ArrayMesh:
	var pts := rounded_rect(w, d, min(r, min(w, d) * 0.45), segs)
	var n := pts.size()
	var top := Vector3(0, h * 0.5, 0)
	var bot := Vector3(0, -h * 0.5, 0)
	var perimeter := 0.0
	var us: Array[float] = []
	for i in n:
		us.append(perimeter)
		perimeter += pts[i].distance_to(pts[(i + 1) % n])
	var body := SurfaceTool.new()
	body.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in n:
		var p0 := pts[i]
		var p1 := pts[(i + 1) % n]
		var edge := p1 - p0
		var nrm := Vector3(edge.y, 0, -edge.x).normalized()
		var a := Vector3(p0.x, h * 0.5, p0.y)
		var b := Vector3(p1.x, h * 0.5, p1.y)
		var c := Vector3(p1.x, -h * 0.5, p1.y)
		var e := Vector3(p0.x, -h * 0.5, p0.y)
		var u0 := us[i] * uv_per_m
		var u1 := (us[i] + p0.distance_to(p1)) * uv_per_m
		var v1 := h * uv_per_m
		body.set_normal(nrm); body.set_uv(Vector2(u0, 0)); body.add_vertex(a)
		body.set_normal(nrm); body.set_uv(Vector2(u1, v1)); body.add_vertex(c)
		body.set_normal(nrm); body.set_uv(Vector2(u1, 0)); body.add_vertex(b)
		body.set_normal(nrm); body.set_uv(Vector2(u0, 0)); body.add_vertex(a)
		body.set_normal(nrm); body.set_uv(Vector2(u0, v1)); body.add_vertex(e)
		body.set_normal(nrm); body.set_uv(Vector2(u1, v1)); body.add_vertex(c)
		var dn := Vector3(0, -1, 0)
		var a2 := bot + Vector3(p0.x, 0, p0.y)
		var b2 := bot + Vector3(p1.x, 0, p1.y)
		body.set_normal(dn); body.set_uv(Vector2(a2.x, a2.z) * uv_per_m); body.add_vertex(b2)
		body.set_normal(dn); body.set_uv(Vector2(a2.x, a2.z) * uv_per_m); body.add_vertex(a2)
		body.set_normal(dn); body.set_uv(Vector2(bot.x, bot.z) * uv_per_m); body.add_vertex(bot)
	var cap := SurfaceTool.new()
	cap.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in n:
		var p0 := pts[i]
		var p1 := pts[(i + 1) % n]
		var a := top + Vector3(p0.x, 0, p0.y)
		var b := top + Vector3(p1.x, 0, p1.y)
		var uv_a := Vector2(p0.x / w + 0.5, p0.y / d + 0.5)
		var uv_b := Vector2(p1.x / w + 0.5, p1.y / d + 0.5)
		var up := Vector3(0, 1, 0)
		cap.set_normal(up); cap.set_uv(uv_a); cap.add_vertex(a)
		cap.set_normal(up); cap.set_uv(uv_b); cap.add_vertex(b)
		cap.set_normal(up); cap.set_uv(Vector2(0.5, 0.5)); cap.add_vertex(top)
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, body.commit_to_arrays())
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, cap.commit_to_arrays())
	return m
