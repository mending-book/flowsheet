import type { Icon } from "./icon";

/**
 * An Item's or a Machine's icon: its initials on a light tile of its color.
 * It only decorates; its name always shows beside it.
 */
export function IconTile({
	icon,
	className = "size-6 text-[10px]",
}: {
	icon: Icon;
	/** The tile's size and the size of its letters. */
	className?: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={`inline-flex shrink-0 items-center justify-center rounded-md leading-none font-bold ${className}`}
			style={{
				color: icon.color,
				backgroundColor: `color-mix(in srgb, ${icon.color} 15%, transparent)`,
			}}
		>
			{icon.initials}
		</span>
	);
}
