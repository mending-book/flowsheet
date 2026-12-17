import { type ReactNode, useId } from "react";
import { problemClass } from "../styles";

/** What ties a field to its label and to the problem under it. */
export interface FieldProps {
	id: string;
	"aria-invalid": boolean;
	"aria-describedby": string | undefined;
}

/**
 * A field of a form or a popup, such as an Item's name, with its label above it and, under it, what is
 * wrong with it in red, if anything.
 */
export function Field({
	label,
	problem = null,
	className = "",
	children,
}: {
	label: string;
	problem?: string | null;
	className?: string;
	/** Draws the field, which spreads `props` on itself. */
	children: (props: FieldProps) => ReactNode;
}) {
	const id = useId();

	return (
		<div className={className}>
			<label htmlFor={id} className="block text-sm font-medium">
				{label}
			</label>
			{children({
				id,
				"aria-invalid": problem !== null,
				"aria-describedby": problem ? `${id}-problem` : undefined,
			})}
			{problem && (
				<p id={`${id}-problem`} className={problemClass}>
					{problem}
				</p>
			)}
		</div>
	);
}
