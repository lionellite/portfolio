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
import { BookOpenText, ExternalLink, FolderKanban, LayoutDashboard, LogOut, Mail, PanelLeft, UserRound } from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from './DashboardLayoutSkeleton';
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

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
  const utils = trpc.useUtils();
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginPending, setLoginPending] = useState(false);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  if (loading) {
    return <DashboardLayoutSkeleton />
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-8 p-8 max-w-md w-full">
          <div className="flex flex-col items-center gap-6">
            <h1 className="text-2xl font-semibold tracking-tight text-center">
              Connexion requise
            </h1>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              L’administration est réservée au propriétaire de ce portfolio.
            </p>
          </div>
          <form className="w-full space-y-3" onSubmit={async event => {
            event.preventDefault();
            setLoginError("");
            setLoginPending(true);
            try {
              const response = await fetch("/api/admin/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ password }),
              });
              if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.error || "Connexion refusée.");
              }
              setPassword("");
              await utils.auth.me.invalidate();
            } catch (error) {
              setLoginError(error instanceof Error ? error.message : "Connexion refusée.");
            } finally {
              setLoginPending(false);
            }
          }}>
            <label htmlFor="admin-password" className="sr-only">Mot de passe administrateur</label>
            <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Mot de passe administrateur" className="w-full h-12 rounded-md border bg-background px-4 text-sm" required />
            {loginError ? <p className="text-sm text-destructive" role="alert">{loginError}</p> : null}
            <Button type="submit" disabled={loginPending} size="lg" className="w-full shadow-lg hover:shadow-xl transition-all">
              {loginPending ? "Vérification…" : "Ouvrir la console"}
            </Button>
          </form>
        </div>
      </div>
    );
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
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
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
                    <strong>CONTROL // 01</strong>
                    <small><i /> LINK_STABLE</small>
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
                  <Avatar className="h-9 w-9 border shrink-0">
                    <AvatarFallback className="text-xs font-medium">
                      {user?.name?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden admin-sidebar__operator">
                    <p className="text-sm font-medium truncate leading-none">
                      {user?.name || "-"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-1.5">
                      OWNER_NODE / {user?.email || "-"}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => window.open("/", "_blank")} className="cursor-pointer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  <span>Voir le portfolio</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setPasswordDialogOpen(true)} className="cursor-pointer">
                  <span className="mr-2">•••</span>
                  <span>Changer le mot de passe</span>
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
                  <span className="tracking-tight text-foreground admin-mobile-title">CONTROL / {activeMenuItem?.label ?? "Menu"}</span>
                </div>
              </div>
            </div>
          </div>
        )}
        <main className="flex-1 p-4 admin-main">{children}</main>
      </SidebarInset>
      <ChangePasswordDialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen} />
    </>
  );
}

function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setStatus("");
    if (newPassword.length < 14) return setStatus("Le nouveau mot de passe doit contenir au moins 14 caractères.");
    if (newPassword !== confirmation) return setStatus("Les deux nouveaux mots de passe ne correspondent pas.");
    setPending(true);
    try {
      const response = await fetch("/api/admin/password", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ currentPassword, newPassword }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Impossible de changer le mot de passe.");
      setCurrentPassword(""); setNewPassword(""); setConfirmation(""); setStatus("Mot de passe mis à jour.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Erreur inattendue."); }
    finally { setPending(false); }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="admin-password-dialog"><DialogHeader><DialogTitle>Changer le mot de passe</DialogTitle><DialogDescription>Minimum 14 caractères. Le nouveau hash est enregistré côté serveur.</DialogDescription></DialogHeader><form className="admin-password-form" onSubmit={submit}><label>Mot de passe actuel<input type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required /></label><label>Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={14} value={newPassword} onChange={event => setNewPassword(event.target.value)} required /></label><label>Confirmer le nouveau mot de passe<input type="password" autoComplete="new-password" minLength={14} value={confirmation} onChange={event => setConfirmation(event.target.value)} required /></label>{status ? <p className="admin-password-status" role="status">{status}</p> : null}<Button type="submit" disabled={pending}>{pending ? "Mise à jour…" : "Enregistrer le nouveau mot de passe"}</Button></form></DialogContent></Dialog>;
}
