export const en = {
	app: {
		title: "Flowsheet",
		screens: "Screens",
		recipes: "Recipes",
		design: "Design",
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
		inUse:
			"A Process in the Flowsheet uses this Recipe, so it can't be deleted.",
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
		fluidAmountOf: "{{amount}} mB × {{item}}",
		chanceOf: "{{amount}} ({{chance}}%)",
		addIngredient: "Add Ingredient",
		addOutput: "Add Output",
		remove: "Remove",
		save: "Save",
		cancel: "Cancel",
		needsMachine: "Name the Machine.",
		needsItem: "Enter a Minecraft ID, such as minecraft:iron_ingot.",
		needsAmount: "Enter a whole number above 0.",
		timePerRun: "Time per Run (seconds)",
		timePerRunHint:
			"Leave it empty for a Recipe without a fixed time, such as a Crafting Table Recipe.",
		needsTimePerRun: "Enter a number of seconds above 0, or leave it empty.",
		secondsPerRun: "{{time}} s per Run",
		chance: "Chance",
		chancePercent: "Chance in percent",
		percent: "%",
		needsChance: "Enter a percentage above 0 and below 100, such as 12.5.",
	},
	units: {
		pieces: "pieces",
		mB: "mB",
	},
	items: {
		heading: "Items",
		empty:
			"No Items yet. The Items your Recipes use are listed here, and you can add more.",
		hint: "An empty display name shows the ID. Count fluids in mB. An Item a Recipe or the Flowsheet uses can't be deleted.",
		id: "ID",
		name: "Display name",
		nameOf: "Display name of {{id}}",
		unit: "Unit",
		unitOf: "Unit of {{id}}",
		add: "Add Item",
		alreadyListed: "This Item is already in the list.",
		delete: "Delete",
		deleteOf: "Delete {{id}}",
	},
	design: {
		noItems:
			"No Items yet. Add the Recipes you use on the Recipe screen first.",
		recipe: "{{machine}}: {{ingredients}} → {{outputs}}",
		targets: "Targets",
		targetsHint: "What the Flowsheet is meant to make, in total.",
		targetsRateHint: "What the Flowsheet is meant to make, {{per}}.",
		mode: "Mode",
		total: "Total",
		rate: "Rate",
		rateUnit: "Unit",
		per: {
			second: "per second",
			minute: "per minute",
			hour: "per hour",
		},
		needsRate: "Enter a number above 0.",
		noTargets: "No Targets yet. Add an Item and how many of it you want.",
		item: "Item",
		chooseItem: "Choose an Item",
		needsItem: "Choose an Item.",
		amount: "Amount",
		addTarget: "Add Target",
		remove: "Remove",
		removeTargetOf: "Remove the {{item}} Target",
		itemOf: "Item of Target {{number}}",
		amountOf: "Amount of Target {{number}}",
		processes: "Processes",
		noProcesses: "No Processes yet. Make an Input with a Recipe to add one.",
		runs: "Runs: {{runs}}",
		runsPer: "Runs: {{runs}} {{per}}",
		machines: "Machines: {{machines}}",
		amountPer: "{{amount}} {{per}}",
		timePerRun: "Time per Run",
		timePerRunOf: "Time per Run of the {{item}} Process, in seconds",
		seconds: "s",
		recipeTime: "(Recipe: {{time}} s)",
		recipeNoTime: "(Recipe: none)",
		removeProcessOf: "Remove the {{item}} Process",
		confirmRemoveProcess: "Remove the {{item}} Process?",
		alsoRemoved:
			"These Processes are no longer needed, so they are removed too: {{processes}}.",
		byproductOf: "Byproduct {{item}}:",
		leaveAsLeftover: "Leave as a Leftover",
		sendIntoStream: "Send into the {{item}} Stream",
		inputs: "Inputs",
		inputsHint:
			"What you have to gather. Make an Input with a Recipe to stop gathering it.",
		makeWith: "Make with a Recipe…",
		makeWithOf: "Make {{item}} with a Recipe",
		leftovers: "Leftovers",
		noLeftovers: "Nothing is left over.",
		loop: "This Process is in a Loop: {{loop}}. Loops aren't supported yet, so it is left out of the results.",
		interdependent:
			"Byproducts make the Runs of these Processes depend on each other: {{processes}}. This can't be solved yet, so it is left out of the results.",
		noLongerMakes:
			"Its Recipe no longer makes {{item}}, so it is left out of the results. Fix the Recipe on the Recipe screen, or remove this Process.",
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
