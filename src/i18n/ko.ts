import type { PartialMessages } from "./en";

export const ko: PartialMessages = {
	app: {
		title: "Flowsheet",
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
		addIngredient: "재료 추가",
		addOutput: "산출물 추가",
		remove: "빼기",
		save: "저장",
		cancel: "취소",
		needsMachine: "기계 이름을 입력하세요.",
		needsItem: "minecraft:iron_ingot 같은 Minecraft ID를 입력하세요.",
		needsAmount: "1 이상의 정수를 입력하세요.",
	},
	items: {
		heading: "아이템",
		empty:
			"아직 아이템이 없습니다. 레시피에 쓴 아이템이 여기에 나오고, 직접 추가할 수도 있습니다.",
		hint: "표시 이름이 비어 있으면 ID가 보입니다. 레시피에서 쓰는 아이템은 삭제할 수 없습니다.",
		id: "ID",
		name: "표시 이름",
		nameOf: "{{id}}의 표시 이름",
		add: "아이템 추가",
		alreadyListed: "이미 목록에 있는 아이템입니다.",
		delete: "삭제",
		deleteOf: "{{id}} 삭제",
	},
};
