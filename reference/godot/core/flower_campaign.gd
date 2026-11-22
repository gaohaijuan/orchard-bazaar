class_name FlowerCampaign
extends RefCounted

const Board = preload("res://core/flower_board.gd")
const LEVEL_FILE := "res://levels/campaign.json"


static func catalog() -> Array:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(LEVEL_FILE))
	if not data is Array:
		push_error("Cannot read Flower Sort campaign data: %s" % LEVEL_FILE)
		return []
	return data


static func open_level(level_id: String) -> Board:
	for definition: Dictionary in catalog():
		if definition["id"] == level_id:
			return Board.new(definition)
	return null


static func resume(saved: Dictionary) -> Board:
	var board: Board = open_level(saved["level_id"])
	if board != null:
		board.restore(saved)
	return board
