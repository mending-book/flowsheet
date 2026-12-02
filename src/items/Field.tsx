import { type ReactNode, useId } from "react";
import { problemClass } from "../styles";

/** What ties a field to its label and to the line under it. */
export interface FieldProps {
	id: string;
	"aria-invalid": boolean;
	"aria-describedby": string | undefined;
}

/**
 * A field of an Item's form, with its label above it and, under it, what is
 * wrong with it in red, or else its hint, if it has one.
 */
export function Field({
	label,
	problem = null,
	hint,
	className = "",
	children,
}: {
	label: string;
	problem?: string | null;
	hint?: string;
	className?: string;
	/** Draws the field, which spreads `props` on itself. */
	children: (props: FieldProps) => ReactNode;
}) {
	const id = useId();
	const under = problem ?? hint;

	return (
		<div className={className}>
			<label htmlFor={id} className="block text-sm font-medium">
				{label}
			</label>
			{children({
				id,
				"aria-invalid": problem !== null,
				"aria-describedby": under ? `${id}-under` : undefined,
			})}
			{under && (
				<p
					id={`${id}-under`}
					className={problem ? problemClass : "mt-1 text-xs text-muted"}
				>
					{under}
				</p>
			)}
		</div>
	);
}
