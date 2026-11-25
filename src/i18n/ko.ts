import type { PartialMessages } from "./en";

export const ko: PartialMessages = {
	app: {
		title: "Flowsheet",
		screens: "화면",
		recipes: "레시피",
		design: "설계",
	},
	url: {
		undecodable:
			"이 링크를 열 수 없습니다. 링크가 잘렸거나 바뀌었을 수 있습니다. 링크는 그대로 두었습니다.",
		startNew: "새 번들 시작하기",
	},
	recipes: {
		heading: "레시피",
		empty:
			"아직 레시피가 없습니다. 사용하는 레시피를 모드에 상관없이 추가하세요.",
		add: "레시피 추가",
		edit: "편집",
		delete: "삭제",
		confirmDelete: "{{machine}} 레시피를 삭제할까요?",
		inUse: "설계에서 쓰는 레시피라 삭제할 수 없습니다.",
	},
	recipe: {
		machine: "기계",
		machineExample: "혼합 (가열)",
		ingredients: "재료",
		outputs: "산출물",
		item: "아이템 ID",
		itemExample: "minecraft:iron_ingot",
		amount: "수량",
		amountOf: "{{amount}} × {{item}}",
		fluidAmountOf: "{{amount}} mB × {{item}}",
		chanceOf: "{{amount}} ({{chance}}%)",
		addIngredient: "재료 추가",
		addOutput: "산출물 추가",
		remove: "빼기",
		save: "저장",
		cancel: "취소",
		needsMachine: "기계 이름을 입력하세요.",
		needsItem: "minecraft:iron_ingot 같은 Minecraft ID를 입력하세요.",
		needsAmount: "1 이상의 정수를 입력하세요.",
		chance: "확률",
		chancePercent: "확률(%)",
		percent: "%",
		needsChance: "12.5처럼 0보다 크고 100보다 작은 백분율을 입력하세요.",
	},
	units: {
		pieces: "개",
		mB: "mB",
	},
	items: {
		heading: "아이템",
		empty:
			"아직 아이템이 없습니다. 레시피에 쓴 아이템이 여기에 나오고, 직접 추가할 수도 있습니다.",
		hint: "표시 이름이 비어 있으면 ID가 보입니다. 유체는 mB로 셉니다. 레시피나 설계에서 쓰는 아이템은 삭제할 수 없습니다.",
		id: "ID",
		name: "표시 이름",
		nameOf: "{{id}}의 표시 이름",
		unit: "단위",
		unitOf: "{{id}}의 단위",
		add: "아이템 추가",
		alreadyListed: "이미 목록에 있는 아이템입니다.",
		delete: "삭제",
		deleteOf: "{{id}} 삭제",
	},
	design: {
		noItems:
			"아직 아이템이 없습니다. 먼저 레시피 화면에서 사용하는 레시피를 추가하세요.",
		recipe: "{{machine}}: {{ingredients}} → {{outputs}}",
		targets: "목표",
		targetsHint: "이 설계로 만들 것과 총 수량입니다.",
		noTargets: "아직 목표가 없습니다. 만들 아이템과 수량을 추가하세요.",
		item: "아이템",
		chooseItem: "아이템 선택",
		needsItem: "아이템을 고르세요.",
		amount: "수량",
		addTarget: "목표 추가",
		remove: "빼기",
		removeTargetOf: "{{item}} 목표 빼기",
		itemOf: "목표 {{number}}의 아이템",
		amountOf: "목표 {{number}}의 수량",
		// The Korean word for Stream isn't chosen yet, so the text added with
		// separate Streams shows in English, the buttons of its forms included.
		processes: "공정",
		noProcesses:
			"아직 공정이 없습니다. 투입을 레시피로 만들면 공정이 생깁니다.",
		runs: "{{runs}}회",
		removeProcessOf: "{{item}} 공정 빼기",
		confirmRemoveProcess: "{{item}} 공정을 뺄까요?",
		alsoRemoved: "더 이상 필요 없는 공정도 함께 빠집니다: {{processes}}.",
		inputs: "투입",
		inputsHint:
			"직접 모아야 하는 것입니다. 레시피로 만들면 더 이상 모으지 않아도 됩니다.",
		makeWith: "레시피로 만들기…",
		makeWithOf: "{{item}}: 레시피로 만들기",
		leftovers: "남는 것",
		noLeftovers: "남는 것이 없습니다.",
		loop: "이 공정은 루프에 들어 있습니다: {{loop}}. 루프는 아직 지원하지 않아 계산에 넣지 않았습니다.",
		noLongerMakes:
			"레시피가 더 이상 {{item}}을(를) 만들지 않아 계산에 넣지 않았습니다. 레시피 화면에서 레시피를 고치거나 이 공정을 빼세요.",
	},
};
