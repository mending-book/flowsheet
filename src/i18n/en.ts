export const en = {
	app: {
		title: "Flowsheet",
		screens: "Screens",
		recipes: "Recipes",
		design: "Design",
		recent: "Recent Bundles",
	},
	url: {
		undecodable:
			"This link can't be opened. It may have been cut off or changed. The link is left as it is.",
		startNew: "Start a new Bundle",
	},
	recent: {
		heading: "Recent Bundles",
		hint: "Kept in this browser only, up to the {{max}} most recently edited Bundles. Click one to open it.",
		empty:
			"No recent Bundles yet. The Bundles you open or edit are kept here, so you can open them again after closing their tab.",
		isOpen: "Open now",
		remove: "Remove",
		removeOf: "Remove '{{bundle}}' from the list",
		confirmRemove:
			"Remove '{{bundle}}' from the list? Unless you saved its link somewhere else, you can't open it again.",
		undecodable: "This Bundle can't be opened",
		edited: "Edited {{time}}",
		details: "{{contents}} · {{edited}}",
		noTargets: "No Targets",
		moreTargets: "{{targets}} and {{count}} more",
		contents: "{{recipes}} · {{items}}",
		recipeCount_one: "{{count}} Recipe",
		recipeCount_other: "{{count}} Recipes",
		itemCount_one: "{{count}} Item",
		itemCount_other: "{{count}} Items",
	},
	recipes: {
		heading: "Recipes",
		empty: "No Recipes yet. Add the Recipes you use, from any mod.",
		add: "Add Recipe",
		edit: "Edit",
		delete: "Delete",
		confirmDelete:
			"Delete this Recipe? The Processes that use it are removed from Flowsheets too.",
		setAsDefault: "Set as default",
		chooseDefaultFor: "Which Item should this be the Default Recipe for?",
		defaultFor: "The Default Recipe for {{items, list}}.",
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
		hint: "An empty display name shows the ID. Count fluids in mB.",
		id: "ID",
		name: "Display name",
		nameOf: "Display name of {{id}}",
		unit: "Unit",
		unitOf: "Unit of {{id}}",
		add: "Add Item",
		alreadyListed: "This Item is already in the list.",
		delete: "Delete",
		deleteOf: "Delete {{id}}",
		confirmDelete:
			"Delete {{item}}? The Recipes and the Flowsheet parts that use it are deleted too.",
	},
	flowsheets: {
		list: "Flowsheets",
		numbered: "Flowsheet {{number}}",
		add: "New Flowsheet",
		name: "Name",
		delete: "Delete this Flowsheet",
		confirmDelete: "Delete {{name}}?",
		chooseMode: "Which mode should the new Flowsheet use?",
		cancel: "Cancel",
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
		modeKept:
			"A Flowsheet keeps its mode. To plan in the other mode, add a new Flowsheet.",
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
		stream: "Stream",
		streamName: "{{item}} {{number}}",
		newStream: "New Stream",
		drawsFrom: "Draws from",
		streamOf: "Stream that Target {{number}} draws from",
		chooseStreams: "Which Stream should each Ingredient draw from?",
		confirmMake: "Make",
		cancel: "Cancel",
		processes: "Processes",
		processName: "{{machine}} → {{streams}}",
		noProcesses: "No Processes yet. Make an Input with a Recipe to add one.",
		runs: "Runs: {{runs}}",
		runsPer: "Runs: {{runs}} {{per}}",
		amountPer: "{{amount}} {{per}}",
		removeProcessOf: "Remove the Process {{process}}",
		confirmRemoveProcess: "Remove the Process {{process}}?",
		alsoRemoved:
			"These Processes are no longer needed, so they are removed too: {{processes}}.",
		ingredientDrawsFrom: "{{item}} draws from",
		ingredientStreamOf: "A Stream {{item}} draws from",
		stopDrawingFrom: "Stop drawing {{item}} from {{stream}}",
		alsoDrawFrom: "Also draw from…",
		alsoDrawFromOf: "Draw {{item}} from another Stream too",
		outputGoesInto: "{{item}} goes into",
		fixed: "{{amount}} · fixed",
		fixedRuns: "Fixed Runs",
		fixedRunsOf: "Fixed Runs of the Process {{process}}",
		fixedOutput: "Fixed output",
		fixedOutputOf: "Fixed output of {{item}} from the Process {{process}}",
		fixedOutputItemOf: "Output the Process {{process}} is fixed by",
		fixedAmount: "Fixed amount",
		fixedAmountOf: "Fixed amount of {{stream}}",
		unfix: "Unfix",
		unfixOf: "Unfix {{name}}",
		needsWhole: "Enter a whole number, 0 or above.",
		needsNumber: "Enter a number, 0 or above.",
		made: "Made: {{amount}}",
		invalidDraw:
			"Draws {{item}} from {{stream}}, but the Recipe no longer has {{item}} as an Ingredient, so this connection carries nothing.",
		invalidPut:
			"Puts {{item}} into {{stream}}, but the Recipe no longer has {{item}} as an Output, so this connection carries nothing.",
		removeConnectionTo: "Remove the connection to {{stream}}",
		confirmCutOff:
			"These Processes no longer lead to any Target, so this change removes them: {{processes}}. Go ahead?",
		streams: "Streams",
		streamsHint:
			"Fix how much a Stream gets from the Processes that put into it, and the rest is worked out around it; an empty field shows the worked-out amount. Draw from moves everything that draws from a Stream onto another Stream of its Item at once. Making a Stream with a Recipe adds a Process that puts into it, also when one does already.",
		drawFrom: "Draw from…",
		drawFromOf:
			"Make everything that draws from {{stream}} draw from another Stream",
		inputs: "Inputs",
		inputsHint:
			"What you have to gather. Make an Input with a Recipe to stop gathering it.",
		make: "Make with its Recipe",
		makeOf: "Make {{item}} with its Recipe",
		makeWithDefault: "Make with the Default Recipe",
		makeWithDefaultOf: "Make {{item}} with the Default Recipe",
		makeWithAnother: "Another Recipe…",
		makeWithAnotherOf: "Make {{item}} with another Recipe",
		leftovers: "Leftovers",
		noLeftovers: "Nothing is left over.",
	},
	graph: {
		heading: "Graph",
		hint: "Select a box to do what the lists below offer for it. A dashed red arrow is a connection to an Item its Recipe no longer has. Ctrl+scroll or pinch to zoom, and drag to move around.",
		input: "Input",
		stream: "Stream",
		process: "Process",
		target: "Target",
		leftover: "{{amount}} · {{leftover}} left over",
		noRecipe: "No Recipe makes this Item yet. Add one on the Recipe screen.",
		selectHelp: "Press Enter or Space to select it, and Escape to unselect it.",
		zoom: "Zoom",
		zoomIn: "Zoom in",
		zoomOut: "Zoom out",
		fitView: "Show the whole graph",
		failed:
			"The graph couldn't be drawn. Reload the page to try again; the lists below still show the results.",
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
