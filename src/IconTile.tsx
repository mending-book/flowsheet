import type { Icon } from "./icon";

/**
 * An Item's or a Machine's icon: its initials on a light tile of its color.
 * It only decorates; its name always shows beside it.
 */
export function IconTile({ icon }: { icon: Icon }) {
	return (
		<span
			aria-hidden="true"
			className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] leading-none font-bold"
			style={{
				color: icon.color,
				backgroundColor: `color-mix(in srgb, ${icon.color} 15%, transparent)`,
			}}
		>
			{icon.initials}
		</span>
	);
}
