import { defineConfig } from "vitepress";

export default defineConfig({
  title: "GANGNIAGA Docs",
  description:
    "Panduan GangNiagaBot: mula pantas, aliran kerja, akses, integrasi dan status ciri.",
  lang: "ms-MY",
  srcDir: ".",
  outDir: "./dist",
  rewrites: { "README.md": "index.md" },
  head: [["link", { rel: "icon", href: "/gn-mark.webp", type: "image/webp" }]],
  markdown: { html: false },
  themeConfig: {
    logo: { src: "/gn-mark.webp", alt: "GANGNIAGA" },
    nav: [
      { text: "Panduan", link: "/" },
      { text: "Status", link: "/status" },
      { text: "Buka aplikasi", link: "https://gangniaga.my/welcome" },
    ],
    sidebar: [
      {
        text: "Mula",
        items: [
          { text: "Peta dokumentasi", link: "/" },
          { text: "Mula pantas", link: "/quickstart" },
          { text: "Status ciri", link: "/status" },
        ],
      },
      {
        text: "Penggunaan",
        items: [
          { text: "Penggunaan harian", link: "/everyday-use" },
          { text: "Ruang Projek dan Boardroom", link: "/workflows" },
          { text: "Penyelesaian masalah", link: "/troubleshooting" },
        ],
      },
      {
        text: "Rujukan",
        items: [
          { text: "Seni bina dan kebenaran", link: "/architecture" },
          { text: "Integrasi dan MCP", link: "/integrations" },
          { text: "Panduan pembangun", link: "/developers" },
        ],
      },
    ],
    search: {
      provider: "local",
      options: {
        translations: {
          button: {
            buttonText: "Cari dokumen",
            buttonAriaLabel: "Cari dokumen",
          },
          modal: {
            noResultsText: "Tiada hasil untuk",
            resetButtonTitle: "Kosongkan carian",
            footer: {
              selectText: "pilih",
              navigateText: "gerak",
              closeText: "tutup",
            },
          },
        },
      },
    },
    outline: { label: "Dalam halaman ini" },
    sidebarMenuLabel: "Menu",
    returnToTopLabel: "Kembali ke atas",
    darkModeSwitchLabel: "Tema",
    docFooter: { prev: "Sebelum", next: "Selepas" },
    footer: { message: "Bring the GANG. We’ll handle the NIAGA." },
  },
});
