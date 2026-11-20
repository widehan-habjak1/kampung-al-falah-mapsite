import Icon from "./Icon.jsx";
export default function Footer() {
  return (
    <footer>
      <strong className="footer-location">• Yeongdeungpo-Gu, Seoul</strong>
      <span>
        © Kampung Al-Falah <span id="year"></span>{" "}
        <span className="footer-separator">|</span>{" "}
        <span data-i="footer">Sebuah peta, sejuta silaturahmi.</span>
      </span>
      <button id="sources">
        <Icon name="info" />{" "}
        <span data-i="sources">Sumber &amp; akurasi data</span>
      </button>
    </footer>
  );
}
