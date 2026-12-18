import { useState } from "react";
import { SourcesPanel, SourcesTrigger } from "./SourcesPanel.jsx";
import { useCopy } from "../i18n.js";

/** Figma Footer/Site (content pages). */
export default function SiteFooter({ onDialog, onSourcesMore }) {
  const { c } = useCopy();
  const [open, setOpen] = useState(false);
  return (
    <footer className="site-footer">
      <p>{c.footer}</p>
      <div className="site-footer-right">
        <button type="button" className="footer-link" onClick={() => onDialog("privacy")}>
          {c.privacy}
        </button>
        <button type="button" className="footer-link" onClick={() => onDialog("contact")}>
          {c.contact}
        </button>
        <div className="sources-anchor">
          {open && (
            <SourcesPanel
              className="is-popover"
              onClose={() => setOpen(false)}
              onMore={() => {
                setOpen(false);
                onSourcesMore();
              }}
            />
          )}
          <SourcesTrigger open={open} onToggle={() => setOpen((v) => !v)} />
        </div>
      </div>
    </footer>
  );
}
