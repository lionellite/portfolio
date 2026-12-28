import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { trpc } from "@/lib/trpc";
import { useIsMobile } from "@/hooks/useMobile";
import { BookOpenText, ExternalLink, Eye, EyeOff, FolderKanban, LayoutDashboard, Lock, LogOut, Mail, PanelLeft, UserRound } from "lucide-react";
import { CSSProperties, FormEvent, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from './DashboardLayoutSkeleton';
import { Button } from "./ui/button";

const menuItems = [
  { icon: LayoutDashboard, label: "Vue d’ensemble", path: "/admin" },
  { icon: UserRound, label: "Profil & parcours", path: "/admin/profil" },
  { icon: FolderKanban, label: "Projets", path: "/admin/projets" },
  { icon: BookOpenText, label: "Articles", path: "/admin/articles" },
  { icon: Mail, label: "Messages", path: "/admin/messages" },
];

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const DEFAULT_WIDTH = 280;
const MIN_WIDTH = 200;
const MAX_WIDTH = 480;

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const { loading, user } = useAuth();

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  if (loading) {
    return <DashboardLayoutSkeleton />
  }

  if (!user) {
    return <AdminLoginScreen />;
  }

  if (user.role !== "admin") {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center gap-4 p-8 max-w-md w-full text-center">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-primary">Accès protégé</p>
          <h1 className="text-3xl font-semibold tracking-tight">Cet espace est privé.</h1>
          <p className="text-sm text-muted-foreground">Votre compte est authentifié, mais ne possède pas les droits d’administration de ce portfolio.</p>
          <Button onClick={() => window.location.assign("/")} variant="outline">Retourner au portfolio</Button>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": `${sidebarWidth}px`,
        } as CSSProperties
      }
    >
      <DashboardLayoutContent setSidebarWidth={setSidebarWidth}>
        {children}
      </DashboardLayoutContent>
    </SidebarProvider>
  );
}

function AdminLoginScreen() {
  const utils = trpc.useUtils();
  const statusQuery = trpc.auth.status.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: async data => {
      setErrorMsg(null);
      utils.auth.me.setData(undefined, data.user);
      await utils.auth.me.invalidate();
    },
    onError: error => {
      setErrorMsg(error.message || "Identifiants invalides.");
    },
  });

  const isConfigured = statusQuery.data?.configured ?? true;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    loginMutation.mutate({ email, password });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f5f8fb] px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#dfe5ec] rounded-lg shadow-[0_12px_30px_rgba(20,32,51,0.08)] p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-md bg-[#0051ba] text-white flex items-center justify-center font-mono text-sm font-bold shrink-0">
            LA
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#0051ba]">
              Administration
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-[#142033]">
              Connexion requise
            </h1>
          </div>
        </div>

        <p className="text-sm text-[#687485] mb-6">
          Connectez-vous avec vos identifiants administrateur pour gérer votre portfolio.
        </p>

        {!isConfigured ? (
          <div className="mb-5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 leading-relaxed">
            <strong>Configuration manquante :</strong> définissez{" "}
            <code className="font-mono">ADMIN_EMAIL</code>,{" "}
            <code className="font-mono">ADMIN_PASSWORD</code> (ou{" "}
            <code className="font-mono">ADMIN_PASSWORD_HASH</code>) et{" "}
            <code className="font-mono">JWT_SECRET</code> dans les variables
            d’environnement du serveur (Render), puis redémarrez le service.
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            {errorMsg}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-email"
              className="block font-mono text-[11px] uppercase tracking-[0.08em] text-[#0051ba]"
            >
              Adresse e-mail
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="vous@exemple.com"
              className="w-full h-11 rounded-md border border-[#cbd5e1] bg-white px-3 text-sm text-[#142033] outline-none focus:border-[#0051ba] focus:ring-2 focus:ring-[#e9f2ff]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block font-mono text-[11px] uppercase tracking-[0.08em] text-[#0051ba]"
            >
              Mot de passe
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="••••••••"
                className="w-full h-11 rounded-md border border-[#cbd5e1] bg-white pl-3 pr-10 text-sm text-[#142033] outline-none focus:border-[#0051ba] focus:ring-2 focus:ring-[#e9f2ff]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#687485] hover:text-[#0051ba]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={loginMutation.isPending || !isConfigured}
            className="w-full h-11 bg-[#0051ba] hover:bg-[#003f91] text-white font-mono text-xs uppercase tracking-[0.06em]"
          >
            <Lock className="mr-2 h-4 w-4" />
            {loginMutation.isPending ? "Connexion…" : "Se connecter"}
          </Button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#dfe5ec] text-center">
          <a
            href="/"
            className="font-mono text-xs text-[#687485] hover:text-[#0051ba] transition-colors"
          >
            ← Retour au portfolio
          </a>
        </div>
      </div>
    </div>
  );
}

type DashboardLayoutContentProps = {
  children: React.ReactNode;
  setSidebarWidth: (width: number) => void;
};

function DashboardLayoutContent({
  children,
  setSidebarWidth,
}: DashboardLayoutContentProps) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const activeMenuItem = menuItems.find(item => item.path === location);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (isCollapsed) {
      setIsResizing(false);
    }
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;

      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);

  return (
    <>
      <div className="relative" ref={sidebarRef}>
        <Sidebar
          collapsible="icon"
          className="border-r-0 admin-sidebar"
          disableTransition={isResizing}
        >
          <SidebarHeader className="h-16 justify-center admin-sidebar__header">
            <div className="flex items-center gap-3 px-2 transition-all w-full admin-sidebar__brand">
              <button
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-accent rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                aria-label="Toggle navigation"
              >
                <PanelLeft className="h-4 w-4 text-muted-foreground" />
              </button>
              {!isCollapsed ? (
                <div className="flex items-center gap-2 min-w-0 admin-sidebar__brand-copy">
                  <span className="admin-sidebar__brand-mark">LA</span>
                  <div>
                    <strong>Portfolio Admin</strong>
                    <small><i /> En ligne</small>
                  </div>
                </div>
              ) : null}
            </div>
          </SidebarHeader>

          <SidebarContent className="gap-0 admin-sidebar__content">
            <SidebarMenu className="px-2 py-1 admin-sidebar__menu">
              {menuItems.map(item => {
                const isActive = location === item.path;
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton
                      isActive={isActive}
                      onClick={() => setLocation(item.path)}
                      tooltip={item.label}
                      className={`h-10 transition-all font-normal`}
                    >
                      <item.icon
                        className={`h-4 w-4 ${isActive ? "text-primary" : ""}`}
                      />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarContent>

          <SidebarFooter className="p-3 admin-sidebar__footer">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-3 rounded-lg px-1 py-1 hover:bg-accent/50 transition-colors w-full text-left group-data-[collapsible=icon]:justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="h-9 w-9 border border-[#bfdbfe] shrink-0">
                    <AvatarFallback className="bg-[#e9f2ff] text-[#0051ba] text-xs font-semibold">
                      {user?.name?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden admin-sidebar__operator">
                    <p className="text-sm font-medium truncate leading-none">
                      {user?.name || "-"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-1.5">
                      {user?.email || "Administrateur"}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => window.open("/", "_blank")} className="cursor-pointer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  <span>Voir le portfolio</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={logout}
                  className="cursor-pointer text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Se déconnecter</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>
        <div
          className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/20 transition-colors ${isCollapsed ? "hidden" : ""}`}
          onMouseDown={() => {
            if (isCollapsed) return;
            setIsResizing(true);
          }}
          style={{ zIndex: 50 }}
        />
      </div>

      <SidebarInset className="admin-inset">
        {isMobile && (
          <div className="flex border-b h-14 items-center justify-between bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:backdrop-blur sticky top-0 z-40">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="h-9 w-9 rounded-lg bg-background" />
              <div className="flex items-center gap-3">
                <div className="flex flex-col gap-1">
                  <span className="tracking-tight text-foreground admin-mobile-title">{activeMenuItem?.label ?? "Administration"}</span>
                </div>
              </div>
            </div>
          </div>
        )}
        <main className="flex-1 p-4 admin-main">{children}</main>
      </SidebarInset>
    </>
  );
}
