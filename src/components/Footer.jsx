export default function Footer() {
  return (
    <footer>
      <span>
        © Kampung Al-Falah <span id="year"></span>{" "}
        <span className="footer-separator">|</span>{" "}
        <span data-i="footer">Sebuah peta, sejuta silaturahmi.</span>
      </span>
      <button id="sources">
        ⓘ <span data-i="sources">Sumber &amp; akurasi data</span>
      </button>
    </footer>
  );
}
