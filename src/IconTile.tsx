import type { Icon } from "./icon";

/**
 * An Item's or a Machine's icon: its initials on a light tile of its color,
 * `size` pixels square, rounded by 28% of that, its initials 46% of it. It
 * only decorates; its name always shows beside it.
 */
export function IconTile({ icon, size = 24 }: { icon: Icon; size?: number }) {
	return (
		<span
			aria-hidden="true"
			className="inline-flex shrink-0 items-center justify-center leading-none font-bold"
			style={{
				width: size,
				height: size,
				borderRadius: size * 0.28,
				fontSize: size * 0.46,
				color: icon.color,
				backgroundColor: `color-mix(in srgb, ${icon.color} 15%, transparent)`,
			}}
		>
			{icon.initials}
		</span>
	);
}
