extends CharacterBody3D
## First-person walk-around: mouse look, WASD, sprint, gravity.

const EYE := 1.62
const SPEED := 2.6
const SPRINT := 4.2
const ACCEL := 12.0
const LOOK := 0.0022

var cam: Camera3D
var _pitch := 0.0
var _frozen := false

func _ready() -> void:
	var shape := CollisionShape3D.new()
	var caps := CapsuleShape3D.new()
	caps.radius = 0.28
	caps.height = 1.7
	shape.shape = caps
	shape.position = Vector3(0, 0.85, 0)
	add_child(shape)
	cam = Camera3D.new()
	cam.name = "Cam"
	cam.fov = 72.0
	cam.position = Vector3(0, EYE, 0)
	add_child(cam)
	cam.current = true

func freeze(on: bool) -> void:
	_frozen = on

func _unhandled_input(event: InputEvent) -> void:
	if _frozen:
		return
	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		return
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		rotate_y(-event.relative.x * LOOK)
		_pitch = clamp(_pitch - event.relative.y * LOOK, -1.2, 1.2)
		cam.rotation.x = _pitch

func _physics_process(delta: float) -> void:
	if _frozen:
		return
	if Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	var dir := Vector3.ZERO
	if Input.is_key_pressed(KEY_W): dir.z -= 1.0
	if Input.is_key_pressed(KEY_S): dir.z += 1.0
	if Input.is_key_pressed(KEY_A): dir.x -= 1.0
	if Input.is_key_pressed(KEY_D): dir.x += 1.0
	var speed := SPRINT if Input.is_key_pressed(KEY_SHIFT) else SPEED
	var wish := (transform.basis * dir.normalized()) * speed
	velocity.x = lerp(velocity.x, wish.x, ACCEL * delta)
	velocity.z = lerp(velocity.z, wish.z, ACCEL * delta)
	if not is_on_floor():
		velocity.y -= 9.8 * delta
	else:
		velocity.y = 0.0
	move_and_slide()
