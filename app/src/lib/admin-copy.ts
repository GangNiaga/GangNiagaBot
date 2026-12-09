import { useUiLanguage } from "@/lib/ui-language";

export type AdminCopy = (english: string, malay: string) => string;
const english: AdminCopy = (value) => value;
const malay: AdminCopy = (_english, value) => value;

export function useAdminCopy(): AdminCopy {
  return useUiLanguage() === "bm" ? malay : english;
}

const navigationBm: Record<string, string> = {
  "What Bots can reach": "Akses Bot",
  "What Bots can do": "Keupayaan Bot",
  "Who can get in": "Akses ahli",
  "What happened": "Rekod aktiviti",
  "What would happen": "Simulasi tindakan",
  Credentials: "Kelayakan akses",
  Boundaries: "Had tindakan",
  Approvals: "Kelulusan",
  Computers: "Komputer",
  Plugins: "Pemalam",
  Providers: "Penyedia",
  Skills: "Kemahiran",
  "Automatic learning": "Pembelajaran automatik",
  "Check-ins": "Semakan berkala",
  "UI components": "Komponen antara muka",
  Playground: "Ruang ujian",
  People: "Ahli",
  Permissions: "Kebenaran",
  "Identity providers": "Penyedia identiti",
  Organization: "Organisasi",
  Audit: "Audit",
  "Audit log": "Log audit",
  "Control what Bots can access outside GangNiagaBot.":
    "Kawal akses Bot di luar GangNiagaBot.",
  "Manage this deployment’s keys and tokens.":
    "Urus kunci dan token untuk pemasangan ini.",
  "Define actions that no Bot may take.":
    "Tetapkan tindakan yang tidak boleh dilakukan oleh mana-mana Bot.",
  "Choose which actions require approval for members’ Bots.":
    "Pilih tindakan Bot milik ahli yang memerlukan kelulusan.",
  "Manage the computers that run Bot tools, when idle ones stop, and where they can connect.":
    "Urus komputer Bot, bila komputer melahu dihentikan dan sambungan yang dibenarkan.",
  "Configure the models, apps, skills, and UI components available to Bots.":
    "Tetapkan model, aplikasi, kemahiran dan komponen antara muka untuk Bot.",
  "Connect services, choose which Bots can use them, and approve MCP servers.":
    "Sambungkan perkhidmatan, pilih Bot yang boleh menggunakannya dan luluskan pelayan MCP.",
  "See which provider serves your Bots' models, and choose which models they may use.":
    "Lihat penyedia model Bot dan pilih model yang boleh digunakan.",
  "Create reusable instructions people can run with /.":
    "Cipta arahan guna semula yang boleh dijalankan dengan /.",
  "Learn from finished conversations, review the skills it proposes, and choose whether people may share theirs.":
    "Belajar daripada perbualan, semak cadangan kemahiran dan tentukan sama ada ahli boleh berkongsi kemahiran.",
  "Turn check-ins on or off, limit them, and see how often people start what Bots raise.":
    "Aktifkan, hadkan dan semak penggunaan cadangan semakan berkala Bot.",
  "Manage custom components that Bots can display in conversations.":
    "Urus komponen tersuai yang boleh dipaparkan oleh Bot dalam perbualan.",
  "Write a component and watch it render as you type.":
    "Tulis dan lihat pratonton komponen semasa menaip.",
  "Review members, manage admin roles, and remove access.":
    "Semak ahli, urus peranan pentadbir dan tarik balik akses.",
  "Choose what people may do with Bots, for everybody and per role or group.":
    "Tetapkan tindakan yang dibenarkan kepada semua ahli atau mengikut peranan dan kumpulan.",
  "Configure your company’s sign-in provider for each email domain, and require SSO.":
    "Tetapkan penyedia log masuk syarikat bagi setiap domain e-mel dan wajibkan SSO.",
  "Deploy governed 12-role AI coworker teams or tailored SME presets with explicit delegation and department channels.":
    "Sediakan organisasi Bot 12 peranan atau templat PKS, dengan delegasi dan saluran jabatan.",
  "Review actions taken in GangNiagaBot and who took them, and record Bots' commands.":
    "Semak pihak yang mengambil tindakan dalam GangNiagaBot dan rekod arahan Bot.",
  "Ask what GangNiagaBot would do if a Bot took an action, and see which control decides.":
    "Semak tindakan yang akan diambil oleh GangNiagaBot dan kawalan yang menentukan keputusan.",
};

export function adminNavigationCopy(label: string, t: AdminCopy): string {
  return t(label, navigationBm[label] ?? label);
}
