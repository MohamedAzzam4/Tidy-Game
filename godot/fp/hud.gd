extends RefCounted
## Ligne-claire HUD built to match the concept frames: cream rounded buttons with
## ink borders, a dark progress track with a warm fill, and a small tool tray.

const INK := Color(0.20, 0.12, 0.08)
const CREAM := Color(0.96, 0.90, 0.77)
const TRACK := Color(0.30, 0.21, 0.17)
const FILL := Color(0.98, 0.72, 0.26)

static func panel(w: float, h: float, bg: Color, radius: int, border: int = 3) -> Panel:
	var p := Panel.new()
	p.size = Vector2(w, h)
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_border_width_all(border)
	sb.border_color = INK
	sb.set_corner_radius_all(radius)
	p.add_theme_stylebox_override("panel", sb)
	return p

static func glyph(p: Control, kind: String) -> void:
	var s := p.size
	var c := s * 0.5
	var ink := INK
	match kind:
		"home":
			var roof := Polygon2D.new()
			roof.polygon = PackedVector2Array([Vector2(c.x - 13, c.y - 1), Vector2(c.x, c.y - 13), Vector2(c.x + 13, c.y - 1)])
			roof.color = ink
			p.add_child(roof)
			var body := ColorRect.new()
			body.color = ink
			body.position = Vector2(c.x - 9, c.y - 1)
			body.size = Vector2(18, 13)
			p.add_child(body)
		"search":
			var ring := panel(19, 19, Color(0, 0, 0, 0), 10, 3)
			ring.position = Vector2(c.x - 11, c.y - 11)
			p.add_child(ring)
			var h := ColorRect.new()
			h.color = ink
			h.position = Vector2(c.x + 4, c.y + 5)
			h.size = Vector2(11, 3.5)
			h.rotation = PI * 0.25
			p.add_child(h)
		"plus":
			for i in 2:
				var b := ColorRect.new()
				b.color = ink
				b.size = Vector2(18, 3.5) if i == 0 else Vector2(3.5, 18)
				b.position = c - b.size * 0.5
				p.add_child(b)
		"minus":
			var b := ColorRect.new()
			b.color = ink
			b.size = Vector2(18, 3.5)
			b.position = c - b.size * 0.5
			p.add_child(b)
		"left", "right":
			var d := -1.0 if kind == "left" else 1.0
			var tri := Polygon2D.new()
			tri.polygon = PackedVector2Array([
				Vector2(c.x + d * 9, c.y),
				Vector2(c.x - d * 5, c.y - 9),
				Vector2(c.x - d * 5, c.y + 9)])
			tri.color = ink
			p.add_child(tri)
		"cassette":
			var body := panel(40, 26, CREAM, 4, 2)
			body.position = Vector2(c.x - 20, c.y - 13)
			p.add_child(body)
			for k in 2:
				var hub := panel(9, 9, Color(0, 0, 0, 0), 5, 2)
				hub.position = Vector2(c.x - 13 + k * 17, c.y - 6)
				p.add_child(hub)
			var win := panel(22, 5, ink, 2, 0)
			win.position = Vector2(c.x - 11, c.y + 6)
			p.add_child(win)
		"tape":
			# roll of tape: a thick ring with a visible core, plus the loose end
			var ring := panel(30, 30, Color(0, 0, 0, 0), 15, 7)
			ring.position = Vector2(c.x - 15, c.y - 17)
			p.add_child(ring)
			var core := panel(8, 8, ink, 4, 0)
			core.position = Vector2(c.x - 4, c.y - 6)
			p.add_child(core)
			var strip := panel(20, 7, ink, 2, 0)
			strip.position = Vector2(c.x + 6, c.y + 10)
			p.add_child(strip)
		"pencil":
			# side-on pencil: body, ferrule, sharpened tip
			var body := panel(24, 11, CREAM, 2, 2)
			body.position = Vector2(c.x - 11, c.y - 5.5)
			p.add_child(body)
			var fer := ColorRect.new()
			fer.color = ink
			fer.size = Vector2(4, 11)
			fer.position = Vector2(c.x - 15, c.y - 5.5)
			p.add_child(fer)
			var wood := Polygon2D.new()
			wood.polygon = PackedVector2Array([
				Vector2(c.x + 13, c.y - 5.5), Vector2(c.x + 22, c.y), Vector2(c.x + 13, c.y + 5.5)])
			wood.color = CREAM
			p.add_child(wood)
			var lead := Polygon2D.new()
			lead.polygon = PackedVector2Array([
				Vector2(c.x + 19, c.y - 2), Vector2(c.x + 22, c.y), Vector2(c.x + 19, c.y + 2)])
			lead.color = ink
			p.add_child(lead)
		"hand":
			var palm := panel(18, 20, ink, 5, 0)
			palm.position = Vector2(c.x - 9, c.y - 7)
			p.add_child(palm)
			for i in 3:
				var f := ColorRect.new()
				f.color = ink
				f.position = Vector2(c.x - 8 + i * 6, c.y - 15)
				f.size = Vector2(3.5, 9)
				p.add_child(f)

static func button(size: float, kind: String) -> Panel:
	var b := panel(size, size, CREAM, 14, 3)
	glyph(b, kind)
	return b

static func build(root: Control, vs: Vector2, collected: int, total: int) -> void:
	root.name = "HudRoot"
	var home := button(56, "home")
	home.name = "HomeButton"
	home.position = Vector2(22, 18)
	root.add_child(home)
	var srch := button(56, "search")
	srch.name = "SearchButton"
	srch.position = Vector2(88, 18)
	root.add_child(srch)

	var minus := button(56, "minus")
	minus.name = "ZoomOutButton"
	minus.position = Vector2(vs.x - 22.0 - 56.0 * 4.0 - 30.0, 18)
	root.add_child(minus)
	var plus := button(56, "plus")
	plus.name = "ZoomIn"
	plus.position = Vector2(vs.x - 22.0 - 56.0 * 3.0 - 20.0, 18)
	root.add_child(plus)
	var lf := button(56, "left")
	lf.name = "StationLeft"
	lf.position = Vector2(vs.x - 22.0 - 56.0 * 2.0 - 10.0, 18)
	root.add_child(lf)
	var rt := button(56, "right")
	rt.name = "StationRight"
	rt.position = Vector2(vs.x - 22.0 - 56.0, 18)
	root.add_child(rt)

	var track := panel(430, 46, TRACK, 13, 3)
	track.name = "ProgressTrack"
	track.position = Vector2((vs.x - 430.0) * 0.5, 22)
	root.add_child(track)
	var fill := panel((430.0 - 12.0) * float(collected) / float(total), 34, FILL, 9, 0)
	fill.name = "Fill"
	fill.position = Vector2(6, 6)
	track.add_child(fill)
	var lab := Label.new()
	lab.name = "CountLabel"
	lab.text = "%d/%d" % [collected, total]
	lab.add_theme_font_size_override("font_size", 25)
	lab.add_theme_color_override("font_color", CREAM)
	lab.add_theme_color_override("font_outline_color", INK)
	lab.add_theme_constant_override("outline_size", 5)
	lab.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lab.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lab.set_anchors_preset(Control.PRESET_FULL_RECT)
	track.add_child(lab)

	var tray := panel(250, 74, CREAM, 14, 3)
	tray.position = Vector2(vs.x - 250.0 - 22.0, vs.y - 74.0 - 20.0)
	root.add_child(tray)
	var tints := [Color(0.84, 0.33, 0.28), Color(0.93, 0.78, 0.34), Color(0.86, 0.55, 0.25)]
	for i in 3:
		var slot := panel(66, 50, tints[i], 9, 3)
		slot.position = Vector2(12 + i * 76, 12)
		tray.add_child(slot)
		var ic := Control.new()
		ic.size = Vector2(66, 50)
		ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		slot.add_child(ic)
		glyph(ic, ["cassette", "tape", "pencil"][i])
