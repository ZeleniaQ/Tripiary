import "./globals.css";
export const metadata = {
  title: "LumaTerra · 城市足迹",
  description: "转动地球，点亮去过的城市，记录旅行回忆。",
  icons: { icon: "/favicon.svg" },
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#050b18",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
