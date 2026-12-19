import aikyaLogo from "../assets/aikya-logo.png";

export default function AppLoading() {
  return (
    <div className="app-loading" role="status" aria-label="Loading campus page">
      <img src={aikyaLogo} alt="AIKYA" className="aikya-official-logo" />
      <div className="app-loading-dots"><span /><span /><span /></div>
    </div>
  );
}

