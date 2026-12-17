import { describe, expect, it } from "vitest";
import { type Bundle, emptyFlowsheet } from "../bundle";
import { Fraction } from "../fraction";
import { createI18n } from "../i18n";
import { describeRecent } from "./describeRecent";

const brass: Bundle = {
	name: "",
	items: [
		{ id: "minecraft:copper_ingot", name: "Copper Ingot", unit: "pieces" },
		{ id: "create:zinc_ingot", name: "", unit: "pieces" },
		{ id: "create:brass_ingot", name: "Brass Ingot", unit: "pieces" },
	],
	tags: [],
	recipes: [
		{
			machine: "Mixing (Heated)",
			ingredients: [
				{ item: "minecraft:copper_ingot", amount: 1 },
				{ item: "create:zinc_ingot", amount: 1 },
			],
			outputs: [{ item: "create:brass_ingot", amount: 2 }],
		},
	],
	flowsheets: [
		{
			...emptyFlowsheet,
			targets: [
				{ item: "create:brass_ingot", amount: Fraction.of(64), stream: 1 },
			],
			processes: [],
		},
	],
};

const en = createI18n("en").t;

describe("an entry's description in the Recent Bundles", () => {
	it("names a Bundle by the name the player gave it, in place of its Targets", () => {
		const named = { ...brass, name: "Wooden tools" };
		expect(describeRecent(named, en)).toEqual({
			title: "Wooden tools",
			contents: "1 Recipe · 3 Items",
		});
		expect(describeRecent({ ...named, flowsheets: [] }, en).title).toBe(
			"Wooden tools",
		);
	});

	it("names the Flowsheet's Targets", () => {
		expect(describeRecent(brass, en).title).toBe("64 × Brass Ingot");
	});

	it("names a Target in rate mode as a rate per the rate unit", () => {
		const perMinute: Bundle = {
			...brass,
			flowsheets: [
				{
					...emptyFlowsheet,
					mode: "rate",
					rateUnit: "minute",
					targets: [
						{ item: "create:brass_ingot", amount: Fraction.of(30), stream: 1 },
					],
					processes: [],
				},
			],
		};

		expect(describeRecent(perMinute, en).title).toBe(
			"30 × Brass Ingot per minute",
		);
	});

	it("counts a fluid Target in mB", () => {
		const milk: Bundle = {
			name: "",
			items: [{ id: "minecraft:milk", name: "Milk", unit: "mB" }],
			tags: [],
			recipes: [],
			flowsheets: [
				{
					...emptyFlowsheet,
					targets: [
						{ item: "minecraft:milk", amount: Fraction.of(1000), stream: 1 },
					],
					processes: [],
				},
			],
		};

		expect(describeRecent(milk, en).title).toBe("1000 mB × Milk");
	});

	it("names three Targets and counts the rest", () => {
		const many: Bundle = {
			...brass,
			flowsheets: [
				{
					...emptyFlowsheet,
					targets: [
						{ item: "create:brass_ingot", amount: Fraction.of(64), stream: 1 },
						{ item: "create:zinc_ingot", amount: Fraction.of(16), stream: 1 },
						{
							item: "minecraft:copper_ingot",
							amount: Fraction.of(8),
							stream: 1,
						},
						{ item: "create:brass_ingot", amount: Fraction.of(4), stream: 1 },
						{ item: "create:zinc_ingot", amount: Fraction.of(2), stream: 1 },
					],
					processes: [],
				},
			],
		};

		expect(describeRecent(many, en).title).toBe(
			"64 × Brass Ingot, 16 × create:zinc_ingot, 8 × Copper Ingot and 2 more",
		);
	});

	it("counts the Recipes and Items", () => {
		expect(describeRecent(brass, en).contents).toBe("1 Recipe · 3 Items");
	});

	it("says when there are no Targets", () => {
		expect(describeRecent({ ...brass, flowsheets: [] }, en).title).toBe(
			"No Targets",
		);
	});

	it("is in Korean for the Korean interface", () => {
		const ko = createI18n("ko").t;
		const korean: Bundle = {
			...brass,
			items: [
				{ id: "minecraft:copper_ingot", name: "구리 주괴", unit: "pieces" },
				{ id: "create:zinc_ingot", name: "", unit: "pieces" },
				{ id: "create:brass_ingot", name: "황동 주괴", unit: "pieces" },
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					targets: [
						{ item: "create:brass_ingot", amount: Fraction.of(64), stream: 1 },
						{ item: "create:zinc_ingot", amount: Fraction.of(16), stream: 1 },
						{
							item: "minecraft:copper_ingot",
							amount: Fraction.of(8),
							stream: 1,
						},
						{ item: "create:brass_ingot", amount: Fraction.of(4), stream: 1 },
					],
					processes: [],
				},
			],
		};

		expect(describeRecent(korean, ko)).toEqual({
			title: "64 × 황동 주괴, 16 × create:zinc_ingot, 8 × 구리 주괴 외 1개",
			contents: "레시피 1개 · 아이템 3개",
		});
		expect(describeRecent({ ...korean, flowsheets: [] }, ko).title).toBe(
			"목표 없음",
		);
	});
});
