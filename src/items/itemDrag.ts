import type { DragEvent } from "react";
import type { ItemId } from "../bundle";

/*
 * Dragging an Item tile out of the Items grid. Only the Targets take it, so
 * a tile dropped on a text field types nothing there.
 */

/** The type a tile's drag carries its Item's ID as. */
const itemDragType = "application/x-flowsheet-item";

/** Starts dragging the tile of the Item `item`. */
export function startItemDrag(event: DragEvent, item: ItemId) {
	event.dataTransfer.setData(itemDragType, item);
	event.dataTransfer.effectAllowed = "copy";
}

/** Whether `event` drags an Item tile. */
export function dragsItem(event: DragEvent): boolean {
	return event.dataTransfer.types.includes(itemDragType);
}

/** The ID of the Item whose tile `event` drops, or null when it drops something else. */
export function droppedItem(event: DragEvent): ItemId | null {
	return event.dataTransfer.getData(itemDragType) || null;
}
