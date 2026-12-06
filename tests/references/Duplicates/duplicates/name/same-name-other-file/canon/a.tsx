export const Tag = ({ size, tone }) => (
	<div style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "2px 6px" }} onClick={select}>
		<Icon size={size} />
		<span style={{ fontSize: "12px", color: tone }}>Beta</span>
		<button type="button" aria-pressed={active} style={{ cursor: "pointer" }}>
			Info
		</button>
	</div>
);
