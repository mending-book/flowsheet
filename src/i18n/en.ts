export const en = {
	app: {
		title: "Flowsheet",
	},
	url: {
		undecodable:
			"This link can't be opened. It may have been cut off or changed. The link is left as it is.",
		startNew: "Start a new Bundle",
	},
	recipes: {
		heading: "Recipes",
		empty: "No Recipes yet. Add the Recipes you use, from any mod.",
		add: "Add Recipe",
		edit: "Edit",
		delete: "Delete",
		confirmDelete: "Delete the {{machine}} Recipe?",
	},
	recipe: {
		machine: "Machine",
		machineExample: "Mixing (Heated)",
		ingredients: "Ingredients",
		outputs: "Outputs",
		item: "Item ID",
		itemExample: "minecraft:iron_ingot",
		amount: "Amount",
		amountOf: "{{amount}} × {{item}}",
		addIngredient: "Add Ingredient",
		addOutput: "Add Output",
		remove: "Remove",
		save: "Save",
		cancel: "Cancel",
		needsMachine: "Name the Machine.",
		needsItem: "Enter a Minecraft ID, such as minecraft:iron_ingot.",
		needsAmount: "Enter a whole number above 0.",
	},
	items: {
		heading: "Items",
		empty:
			"No Items yet. The Items your Recipes use are listed here, and you can add more.",
		hint: "An empty display name shows the ID. An Item a Recipe uses can't be deleted.",
		id: "ID",
		name: "Display name",
		nameOf: "Display name of {{id}}",
		add: "Add Item",
		alreadyListed: "This Item is already in the list.",
		delete: "Delete",
		deleteOf: "Delete {{id}}",
	},
};

/**
 * Every key of the interface text. English has them all, and each `t()` key
 * must be one of them.
 */
export type Messages = typeof en;

/**
 * Another language's text: any of English's keys, and only those.
 * A key the language lacks shows in English.
 */
export type PartialMessages = DeepPartial<Messages>;

type DeepPartial<T> = {
	[K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]>;
};
