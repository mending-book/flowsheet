import type { PartialMessages } from "./en";

export const ko: PartialMessages = {
	app: {
		title: "Flowsheet",
		recipes: "레시피",
		recent: "최근 번들",
	},
	url: {
		undecodable:
			"이 링크를 열 수 없습니다. 링크가 잘렸거나 바뀌었을 수 있습니다. 링크는 그대로 두었습니다.",
		startNew: "새 번들 시작하기",
	},
	recent: {
		heading: "최근 번들",
		hint: "이 브라우저에만, 최근에 편집한 번들 {{max}}개까지 남습니다. 누르면 그 번들이 열립니다.",
		empty:
			"아직 최근 번들이 없습니다. 열거나 편집한 번들이 여기에 남아, 탭을 닫아도 다시 열 수 있습니다.",
		isOpen: "지금 열림",
		remove: "빼기",
		removeOf: "'{{bundle}}': 목록에서 빼기",
		confirmRemove:
			"'{{bundle}}'을(를) 목록에서 뺄까요? 링크를 따로 저장해 두지 않았다면 다시 열 수 없습니다.",
		undecodable: "열 수 없는 번들",
		edited: "{{time}} 편집",
		details: "{{contents}} · {{edited}}",
		noTargets: "목표 없음",
		moreTargets: "{{targets}} 외 {{count}}개",
		contents: "{{recipes}} · {{items}}",
		recipeCount_other: "레시피 {{count}}개",
		itemCount_other: "아이템 {{count}}개",
	},
	recipes: {
		heading: "레시피",
		empty:
			"아직 레시피가 없습니다. 사용하는 레시피를 모드에 상관없이 추가하세요.",
		add: "레시피 추가",
		edit: "편집",
		delete: "삭제",
		// The redesign's new text, such as the warning before deleting, is in
		// English only for now.
		setAsDefault: "기본 레시피로",
		chooseDefaultFor: "어느 아이템의 기본 레시피로 할까요?",
		defaultFor: "{{items, list}}의 기본 레시피입니다.",
	},
	recipe: {
		machine: "기계",
		machineExample: "혼합 (가열)",
		ingredients: "재료",
		outputs: "산출물",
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
		needsAmount: "1 이상의 정수를 입력하세요.",
		chance: "확률",
		chancePercent: "확률(%)",
		percent: "%",
	},
	units: {
		pieces: "개",
		mB: "mB",
	},
	items: {
		heading: "아이템",
		empty:
			"아직 아이템이 없습니다. 레시피에 쓴 아이템이 여기에 나오고, 직접 추가할 수도 있습니다.",
		hint: "유체는 mB로 셉니다.",
		id: "ID",
		name: "표시 이름",
		nameOf: "{{id}}의 표시 이름",
		unit: "단위",
		unitOf: "{{id}}의 단위",
		add: "아이템 추가",
		delete: "삭제",
		deleteOf: "{{id}} 삭제",
	},
	flowsheets: {
		list: "설계 목록",
		numbered: "설계 {{number}}",
		add: "새 설계",
		name: "이름",
		delete: "이 설계 삭제",
		confirmDelete: "'{{name}}'을(를) 삭제할까요?",
		chooseMode: "새 설계를 어떤 방식으로 만들까요?",
		cancel: "취소",
	},
	design: {
		noItems:
			"아직 아이템이 없습니다. 먼저 레시피 화면에서 사용하는 레시피를 추가하세요.",
		recipe: "{{machine}}: {{ingredients}} → {{outputs}}",
		targets: "목표",
		targetsHint: "이 설계로 만들 것과 총 수량입니다.",
		targetsRateHint: "이 설계로 만들 것과 {{per}} 수량입니다.",
		mode: "방식",
		total: "총량",
		rate: "속도",
		rateUnit: "단위",
		modeKept:
			"설계의 방식은 바꿀 수 없습니다. 다른 방식으로 계획하려면 새 설계를 추가하세요.",
		per: {
			second: "초당",
			minute: "분당",
			hour: "시간당",
		},
		needsRate: "0보다 큰 수를 입력하세요.",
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
		// separate Streams shows in English, the buttons of its forms and the
		// choice of the Stream each Output goes into included. So does the text
		// that changes connections: the Streams list, Draw from, the Streams an
		// Ingredient draws from or a Target takes from, and invalid connections.
		processes: "공정",
		noProcesses:
			"아직 공정이 없습니다. 투입을 레시피로 만들면 공정이 생깁니다.",
		runs: "{{runs}}회",
		runsPer: "{{per}} {{runs}}회",
		amountPer: "{{per}} {{amount}}",
		removeProcessOf: "{{process}} 공정 빼기",
		confirmRemoveProcess: "{{process}} 공정을 뺄까요?",
		alsoRemoved: "더 이상 필요 없는 공정도 함께 빠집니다: {{processes}}.",
		fixed: "{{amount}} · 고정",
		fixedRuns: "고정 횟수",
		fixedRunsOf: "{{process}} 공정의 고정 횟수",
		fixedOutput: "고정 생산량",
		fixedOutputOf: "{{process}} 공정의 {{item}} 고정 생산량",
		fixedOutputItemOf: "{{process}} 공정에서 생산량을 고정할 산출물",
		fixedAmount: "고정량",
		fixedAmountOf: "{{stream}}의 고정량",
		unfix: "고정 풀기",
		unfixOf: "{{name}} 고정 풀기",
		needsWhole: "0 이상의 정수를 입력하세요.",
		needsNumber: "0 이상의 수를 입력하세요.",
		made: "만드는 양: {{amount}}",
		confirmCutOff:
			"더 이상 목표로 이어지지 않는 공정이 있어, 이 변경으로 함께 빠집니다: {{processes}}. 계속할까요?",
		inputs: "투입",
		inputsHint:
			"직접 모아야 하는 것입니다. 레시피로 만들면 더 이상 모으지 않아도 됩니다.",
		make: "레시피로 만들기",
		makeOf: "{{item}}: 레시피로 만들기",
		makeWithDefault: "기본 레시피로 만들기",
		makeWithDefaultOf: "{{item}}: 기본 레시피로 만들기",
		makeWithAnother: "다른 레시피로…",
		makeWithAnotherOf: "{{item}}: 다른 레시피로 만들기",
		leftovers: "남는 것",
		noLeftovers: "남는 것이 없습니다.",
	},
	graph: {
		heading: "그래프",
		// hint names Stream, so it is left in English until the Korean word for Stream is decided.
		input: "투입",
		// stream is left in English until the Korean word for Stream is decided.
		process: "공정",
		target: "목표",
		zoom: "확대·축소",
		zoomIn: "확대",
		zoomOut: "축소",
		fitView: "그래프 전체 보기",
		failed:
			"그래프를 그리지 못했습니다. 페이지를 새로 고쳐 다시 시도하세요. 왼쪽 패널의 목록에는 결과가 그대로 나옵니다.",
	},
};
