import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CloseGlyph, PlusGlyph } from "../glyphs";
import { fetchPreset } from "../preset/fetchPreset";
import {
	buttonClass,
	fieldClass,
	popupLabelClass,
	problemClass,
} from "../styles";
import { enterUrl, type PresetField } from "./presetFields";

/** A change to the Presets' fields. */
export type FieldsChange = (fields: PresetField[]) => PresetField[];

/**
 * The Presets field of the New Bundle popup: a field for each Preset's URL,
 * always one at least, and + Add Preset for another. It fetches each URL as it
 * is entered, and cancels the fetch when the URL changes, its field goes, or
 * the popup closes.
 */
export function PresetFields({
	fields,
	onChange,
}: {
	fields: PresetField[];
	onChange: (change: FieldsChange) => void;
}) {
	const { t } = useTranslation();
	/** The key the next field gets. */
	const nextKey = useRef(Math.max(...fields.map(({ key }) => key)) + 1);
	/** The key of the field + Add Preset added last, which gets the focus. */
	const [added, setAdded] = useState<number | null>(null);
	/** How to cancel the fetch of each field's URL, by the field's key. */
	const fetches = useRef(new Map<number, AbortController>());

	useEffect(() => {
		const going = fetches.current;
		return () => {
			for (const fetching of going.values()) fetching.abort();
			going.clear();
		};
	}, []);

	/** Changes the field whose key is `key` to `field`. */
	const replace = (key: number, field: PresetField) =>
		onChange((fields) =>
			fields.map((listed) => (listed.key === key ? field : listed)),
		);

	const cancelFetch = (key: number) => {
		fetches.current.get(key)?.abort();
		fetches.current.delete(key);
	};

	/** The player entered `text` in `field`: fetches its URL, unless it is fetched already. */
	const enter = (field: PresetField, text: string) => {
		const { key } = field;
		const entered = enterUrl(field, text);
		if (entered === field) return;
		cancelFetch(key);
		replace(key, entered);
		const { url } = entered;
		if (url === "") return;

		const fetching = new AbortController();
		fetches.current.set(key, fetching);
		fetchPreset(url, fetch, fetching.signal).then(
			(fetched) => {
				fetches.current.delete(key);
				// What is wrong with a file is for whoever made it.
				if ("reason" in fetched) console.warn(url, fetched.reason);
				onChange((fields) =>
					fields.map((listed) =>
						listed.key === key && listed.url === url
							? { ...listed, fetched }
							: listed,
					),
				);
			},
			(error: unknown) => {
				if (!fetching.signal.aborted) console.error(error);
			},
		);
	};

	/** Removes the field whose key is `key`. The last one leaves an empty field in its place. */
	const remove = (key: number) => {
		cancelFetch(key);
		const empty = { key: nextKey.current++, url: "" };
		onChange((fields) => {
			const left = fields.filter((field) => field.key !== key);
			return left.length > 0 ? left : [empty];
		});
	};

	const add = () => {
		const key = nextKey.current++;
		onChange((fields) => [...fields, { key, url: "" }]);
		setAdded(key);
	};

	return (
		<fieldset>
			<legend className={popupLabelClass}>{t("presets.heading")}</legend>
			<ul className="mb-2 space-y-2">
				{fields.map((field) => (
					<li key={field.key}>
						<PresetUrlField
							field={field}
							removable={fields.length > 1 || field.url !== ""}
							focusOnMount={field.key === added}
							onEnter={(text) => enter(field, text)}
							onRemove={() => remove(field.key)}
						/>
					</li>
				))}
			</ul>
			<button
				type="button"
				onClick={add}
				className={`${buttonClass} flex items-center gap-1`}
			>
				<PlusGlyph />
				{t("presets.add")}
			</button>
		</fieldset>
	);
}

/**
 * A Preset's URL, with × to remove it when `removable`. Under it, while its
 * URL loads, "Loading…"; once loaded, how many Recipes and Items it has; and
 * when it can't be used, why. What is typed is entered when the player pastes
 * it, presses Enter, or leaves the field having changed it; until then
 * nothing is fetched.
 */
function PresetUrlField({
	field,
	removable,
	focusOnMount,
	onEnter,
	onRemove,
}: {
	field: PresetField;
	removable: boolean;
	/** Whether it takes the focus when it appears, as one added by + Add Preset does. */
	focusOnMount: boolean;
	/** The player entered `text`. */
	onEnter: (text: string) => void;
	onRemove: () => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [text, setText] = useState(field.url);
	const { url, fetched } = field;
	const problem = fetched && "problem" in fetched ? fetched : null;

	useEffect(() => {
		if (focusOnMount) inputRef.current?.focus();
	}, [focusOnMount]);

	const status =
		url === ""
			? null
			: !fetched
				? t("presets.loading")
				: "preset" in fetched
					? t("recent.contents", {
							recipes: t("recent.recipeCount", {
								count: fetched.preset.recipes.length,
							}),
							items: t("recent.itemCount", {
								count: fetched.preset.items.length,
							}),
						})
					: fetched.problem === "notThere"
						? t("presets.problem.notThere", { status: fetched.status })
						: t(`presets.problem.${fetched.problem}`);

	return (
		<div>
			<div className="flex items-center gap-2">
				<input
					ref={inputRef}
					type="url"
					value={text}
					onChange={(event) => {
						setText(event.target.value);
						const { nativeEvent } = event;
						if (
							"inputType" in nativeEvent &&
							nativeEvent.inputType === "insertFromPaste"
						) {
							onEnter(event.target.value);
						}
					}}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							// Entering the URL, not creating the Bundle.
							event.preventDefault();
							onEnter(text);
						}
					}}
					// Only a changed URL, so that moving on from a URL with a problem
					// doesn't fetch it again; Enter does.
					onBlur={() => {
						if (text.trim() !== url) onEnter(text);
					}}
					placeholder={t("presets.urlExample")}
					aria-label={t("presets.url")}
					aria-invalid={problem !== null}
					aria-describedby={problem ? `${id}-problem` : undefined}
					autoCapitalize="none"
					autoCorrect="off"
					spellCheck={false}
					className={`${fieldClass(problem !== null)} min-w-0 flex-1`}
				/>
				{removable && (
					<button
						type="button"
						onClick={onRemove}
						aria-label={t("presets.remove")}
						title={t("presets.remove")}
						className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
					>
						<CloseGlyph />
					</button>
				)}
			</div>
			<div aria-live="polite">
				{status && (
					<p
						id={`${id}-problem`}
						className={problem ? problemClass : "mt-1 text-sm text-muted"}
					>
						{status}
					</p>
				)}
			</div>
		</div>
	);
}
