export const PromoPanel = () => (
	<section style={{ padding: "16px", background: "#f5f5f5", borderRadius: "6px" }} onMouseEnter={open}>
		<h2 style={{ fontSize: "18px", color: "#111", letterSpacing: "0.5px" }}>Monthly offer</h2>
		<div style={{ display: "flex", gap: "12px", boxShadow: "0 1px 2px #0002" }}>
			<Badge tone="muted" count={2} />
			<span style={{ cursor: "pointer", opacity: "0.9" }}>Starts now</span>
		</div>
		<button type="button" aria-pressed={active} onClick={toggle} style={{ cursor: "pointer" }}>
			Save
		</button>
	</section>
);
