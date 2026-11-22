class_name FlowerBoard
extends RefCounted

const WON := &"won"
const STUCK := &"stuck"
const PLAYING := &"playing"

var _level: Dictionary
var _position: Dictionary
var _history: Array = []


func _init(definition: Dictionary) -> void:
	_level = definition.duplicate(true)
	restart()


func restart() -> void:
	_position = {
		"ropes": _level["ropes"].duplicate(true),
		"collected": [],
		"extra_rope": false,
	}
	_history.clear()
	_resolve(_position)


func position() -> Dictionary:
	return _position.duplicate(true)


func target_pots() -> int:
	return int(_level["target"])


func snapshot() -> Dictionary:
	return {
		"level_id": _level["id"],
		"position": position(),
		"history": _history.duplicate(true),
	}


func restore(saved: Dictionary) -> void:
	_position = saved["position"].duplicate(true)
	_history = saved["history"].duplicate(true)


func status() -> StringName:
	if _won(_position):
		return WON
	if not _moves(_position, true).is_empty():
		return PLAYING
	return STUCK


func can_move(from: int, first: int, to: int) -> bool:
	return _can_move(_position, from, first, to)


func try_move(from: int, first: int, to: int) -> Dictionary:
	if not can_move(from, first, to):
		return {}
	_history.push_back(position())
	var events: Array[Dictionary] = _perform_move(_position, Vector3i(from, first, to))
	return {"events": events, "status": status()}


func undo() -> bool:
	if _history.is_empty():
		return false
	_position = _history.pop_back()
	return true


func add_parking_rope() -> bool:
	if _won(_position) or _position["extra_rope"]:
		return false
	_history.push_back(position())
	var capacity: int = 0
	for rope: Dictionary in _level["ropes"]:
		capacity = maxi(capacity, int(rope["capacity"]))
	_position["ropes"].append({"capacity": capacity, "flowers": []})
	_position["extra_rope"] = true
	return true


func find_hint(max_positions: int = 2500) -> Dictionary:
	if _won(_position):
		return {"status": WON}
	var queue: Array[Dictionary] = [{"position": _position, "first": Vector3i.ZERO}]
	var seen: Dictionary = {JSON.stringify(_position): true}
	var truncated := false
	var head := 0
	while head < queue.size():
		var node: Dictionary = queue[head]
		for move: Vector3i in _moves(node["position"]):
			var next: Dictionary = node["position"].duplicate(true)
			_perform_move(next, move)
			var first: Vector3i = move if head == 0 else node["first"]
			if _won(next):
				return {"status": &"found", "move": first}
			var key: String = JSON.stringify(next)
			if seen.has(key):
				continue
			if seen.size() >= max_positions:
				truncated = true
				continue
			seen[key] = true
			queue.append({"position": next, "first": first})
		head += 1
	return {"status": &"unknown" if truncated else &"unreachable"}


func _won(state: Dictionary) -> bool:
	return state["collected"].size() >= target_pots()


func _moves(state: Dictionary, stop_at_first: bool = false) -> Array[Vector3i]:
	var moves: Array[Vector3i] = []
	var ropes: Array = state["ropes"]
	for from in ropes.size():
		if ropes[from] == null or _locked(ropes[from], state["collected"]):
			continue
		for first in ropes[from]["flowers"].size():
			for to in ropes.size():
				if _can_move(state, from, first, to):
					moves.append(Vector3i(from, first, to))
					if stop_at_first:
						return moves
	return moves


func _can_move(state: Dictionary, from: int, first: int, to: int) -> bool:
	var ropes: Array = state["ropes"]
	if from == to or from < 0 or to < 0 or from >= ropes.size() or to >= ropes.size():
		return false
	if _won(state) or ropes[from] == null or ropes[to] == null:
		return false
	var source: Dictionary = ropes[from]
	var destination: Dictionary = ropes[to]
	if _locked(source, state["collected"]) or _locked(destination, state["collected"]):
		return false
	var source_flowers: Array = source["flowers"]
	var destination_flowers: Array = destination["flowers"]
	if first < 0 or first >= source_flowers.size():
		return false
	var count: int = source_flowers.size() - first
	if destination_flowers.size() + count > int(destination["capacity"]):
		return false
	if destination_flowers.is_empty():
		return true
	var lead: Variant = source_flowers[first]
	var tail: Variant = destination_flowers.back()
	return _can_join(lead) and _can_join(tail) and _color(lead) == _color(tail)


func _perform_move(state: Dictionary, move: Vector3i) -> Array[Dictionary]:
	var source: Array = state["ropes"][move.x]["flowers"]
	var destination: Array = state["ropes"][move.z]["flowers"]
	destination.append_array(source.slice(move.y))
	source.resize(move.y)
	return _resolve(state)


func _resolve(state: Dictionary) -> Array[Dictionary]:
	var events: Array[Dictionary] = []
	var ropes: Array = state["ropes"]
	var collected: Array = state["collected"]
	while not _won(state):
		_reveal_tails(ropes, events)
		var index: int = _ready_rope(state)
		if index == -1:
			break
		var locked_before: Array[int] = _locked_ropes(state)
		var pot: String = ropes[index]["pot"]
		var wave: int = collected.size()
		collected.push_back(pot)
		events.append({"kind": &"collect", "rope": index, "color": pot})

		var waves: Array = _level.get("waves", [])
		ropes[index] = waves[wave].duplicate(true) if wave < waves.size() and waves[wave] != null else null
		var replacement: Variant = ropes[index]
		if replacement != null:
			replacement = replacement.duplicate(true)
		events.append({"kind": &"replace", "rope": index, "replacement": replacement})

		for locked_index: int in locked_before:
			if not _locked(ropes[locked_index], collected):
				events.append({"kind": &"unlock", "rope": locked_index})
		if pot == _level.get("sun_color", ""):
			_thaw(ropes, events)
	return events


func _ready_rope(state: Dictionary) -> int:
	var ropes: Array = state["ropes"]
	for index in ropes.size():
		if ropes[index] == null:
			continue
		var rope: Dictionary = ropes[index]
		var target: String = rope.get("pot", "")
		var flowers: Array = rope["flowers"]
		if target.is_empty() or flowers.size() != int(rope["capacity"]):
			continue
		if rope.get("frozen", false) or _locked(rope, state["collected"]):
			continue
		var all_match := true
		for piece: Variant in flowers:
			if piece is Dictionary or _color(piece) != target:
				all_match = false
				break
		if all_match:
			return index
	return -1


func _reveal_tails(ropes: Array, events: Array[Dictionary]) -> void:
	for index in ropes.size():
		if ropes[index] == null:
			continue
		var flowers: Array = ropes[index]["flowers"]
		if flowers.is_empty():
			continue
		var tail: Variant = flowers.back()
		if tail is Dictionary and tail.get("hidden", false):
			flowers[-1] = tail["color"]
			events.append({"kind": &"reveal", "rope": index, "color": tail["color"]})


func _thaw(ropes: Array, events: Array[Dictionary]) -> void:
	for index in ropes.size():
		if ropes[index] == null:
			continue
		var rope: Dictionary = ropes[index]
		if rope.erase("frozen"):
			events.append({"kind": &"thaw_pot", "rope": index})
		var flowers: Array = rope["flowers"]
		for cell in flowers.size():
			var piece: Variant = flowers[cell]
			if piece is Dictionary and piece.get("frozen", false):
				flowers[cell] = piece["color"]
				events.append({"kind": &"thaw_flower", "rope": index, "cell": cell})


func _locked_ropes(state: Dictionary) -> Array[int]:
	var result: Array[int] = []
	var ropes: Array = state["ropes"]
	for index in ropes.size():
		if ropes[index] != null and _locked(ropes[index], state["collected"]):
			result.append(index)
	return result


static func _locked(rope: Dictionary, collected: Array) -> bool:
	var lock: Dictionary = rope.get("lock", {})
	if lock.is_empty():
		return false
	var count: int = collected.count(lock["color"]) if lock.has("color") else collected.size()
	return count < int(lock["count"])


func _can_join(piece: Variant) -> bool:
	if not piece is Dictionary:
		return true
	if piece.get("hidden", false):
		return false
	return not (piece.get("frozen", false) and _level.get("ice_blocks_join", false))


static func _color(piece: Variant) -> String:
	return String(piece["color"]) if piece is Dictionary else String(piece)
