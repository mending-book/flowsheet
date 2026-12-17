import { type ReactNode, useEffect, useEffectEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
	type Bundle,
	type Flowsheet,
	type ItemId,
	recipeChoices,
} from "../bundle";
import { Fraction } from "../fraction";
import { PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { machineIcon } from "../icon";
import { madePerRun } from "../solver/solve";
import { useItemText } from "../useItemText";
import type { Size } from "./layout";
import { recipeAt, useResultText } from "./ResultControls";

/** How wide a menu over the graph is, in pixels. */
const menuWidth = 280;

/** How far a menu keeps from what it opens at, and from the edges of the graph's frame, in pixels. */
const gap = 8;

/**
 * Where a menu opens in the graph's frame, in pixels from its top left: at
 * the left `x`, under `bottom` or over `top`. A point has the same top and
 * bottom.
 */
export interface MenuAnchor {
	x: number;
	top: number;
	bottom: number;
}

/**
 * A small menu over the graph: a white card, 280 pixels wide, with a title
 * and a list of choices. It opens under `at` in the upper part of the
 * graph's frame, of size `frame`, and over it in the lower part. Its first
 * choice has focus. Escape, or a click beside it, closes it.
 */
export function GraphMenu({
	title,
	at,
	frame,
	onClose,
	children,
}: {
	title: string;
	at: MenuAnchor;
	frame: Size;
	onClose: () => void;
	children: ReactNode;
}) {
	const menu = useRef<HTMLDivElement>(null);
	const close = useEffectEvent(onClose);

	useEffect(() => {
		menu.current?.querySelector("button")?.focus();
		const onPointerDown = (event: PointerEvent) => {
			if (
				event.target instanceof Node &&
				!menu.current?.contains(event.target)
			) {
				close();
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") close();
		};
		document.addEventListener("pointerdown", onPointerDown, true);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown, true);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, []);

	const below = at.bottom < frame.height * 0.6;
	const left = Math.max(gap, Math.min(at.x, frame.width - menuWidth - gap));
	return (
		<div
			ref={menu}
			role="dialog"
			aria-label={title}
			className="absolute z-20 flex flex-col rounded-xl border border-line bg-surface p-2 shadow-popup"
			style={{
				left,
				width: menuWidth,
				...(below
					? {
							top: at.bottom + gap,
							maxHeight: frame.height - at.bottom - 2 * gap,
						}
					: {
							bottom: frame.height - at.top + gap,
							maxHeight: at.top - 2 * gap,
						}),
			}}
		>
			<p className="px-1.5 pt-0.5 pb-2 text-[13px] font-semibold">{title}</p>
			<div className="flex min-h-0 flex-col gap-1 overflow-y-auto">
				{children}
			</div>
		</div>
	);
}

/** One choice in a menu over the graph: a row the player clicks. */
function MenuChoice({
	onClick,
	title,
	children,
}: {
	onClick: () => void;
	title?: string;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			title={title}
			className="flex w-full items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-left text-[13px] hover:border-accent-line hover:bg-accent-soft focus-visible:border-accent focus-visible:outline-none"
		>
			{children}
		</button>
	);
}

/**
 * A choice for each Recipe that makes `item`: its Machine's icon and name,
 * and in short what it uses and how much of the Item a Run makes, such as
 * "1 Oak Log → 4". The Default Recipe comes first, marked Default. When no
 * Recipe makes the Item, the one choice is a new Recipe that makes it.
 */
export function RecipeChoices({
	bundle,
	flowsheet,
	item,
	onPick,
	onNew,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	item: ItemId;
	onPick: (recipe: number) => void;
	/** Starts a new Recipe that makes the Item. */
	onNew: () => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(bundle.items, bundle.tags);
	const { quantityText } = useResultText(bundle, flowsheet);
	const choices = recipeChoices(bundle, item);
	if (choices.length === 0) {
		return (
			<PlusChoice
				label={t("items.newRecipeMaking", { item: nameOf(item) })}
				onPick={onNew}
			/>
		);
	}

	return choices.map((index, order) => {
		const recipe = recipeAt(bundle, index);
		const ingredients = recipe.ingredients
			.map((ingredient) =>
				t("graph.amountOfItem", {
					amount: quantityText(ingredient, Fraction.of(ingredient.amount)),
					item: nameOf(ingredient),
				}),
			)
			.join(" + ");
		const made = quantityText(item, madePerRun(recipe, item));
		const summary = t("graph.recipeSummary", { ingredients, made });
		return (
			<MenuChoice
				key={index}
				onClick={() => onPick(index)}
				title={t("design.recipe", {
					machine: recipe.machine,
					ingredients,
					outputs: made,
				})}
			>
				<IconTile icon={machineIcon(recipe.machine)} size={20} />
				<span className="shrink-0 font-medium">{recipe.machine}</span>
				{order === 0 && (
					<span className="shrink-0 rounded-md bg-default-soft px-1.5 py-px text-[10.5px] font-semibold text-default-ink">
						{t("graph.default")}
					</span>
				)}
				<span className="ml-auto min-w-0 truncate text-xs text-muted">
					{summary}
				</span>
			</MenuChoice>
		);
	});
}

/** The choice to gather an Ingredient instead of drawing it from a Stream. */
export function GatherChoice({ onGather }: { onGather: () => void }) {
	const { t } = useTranslation();
	return (
		<MenuChoice onClick={onGather}>
			<span className="font-semibold text-gather-ink">
				{t("graph.gatherIt")}
			</span>
			<span className="ml-auto text-xs text-muted">
				{t("graph.gatherItHint")}
			</span>
		</MenuChoice>
	);
}

/** The choice to put an Output into a new Stream. */
export function NewStreamChoice({ onPick }: { onPick: () => void }) {
	const { t } = useTranslation();
	return <PlusChoice label={t("graph.newStream")} onPick={onPick} />;
}

/** A choice that starts something new, such as a Stream: a + and `label`, in the accent color. */
function PlusChoice({ label, onPick }: { label: string; onPick: () => void }) {
	return (
		<MenuChoice onClick={onPick}>
			<span className="text-accent-ink">
				<PlusGlyph />
			</span>
			<span className="font-medium text-accent-ink">{label}</span>
		</MenuChoice>
	);
}
