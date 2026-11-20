import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import AppHeader from "@/components/AppHeader";
import SettingsNav from "@/components/settings/SettingsNav";
import { getCurrentUser } from "@/lib/server/auth";

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <Container maxWidth="lg" component="main" sx={{ flexGrow: 1, py: { xs: 2, sm: 3 } }}>
        <SettingsNav />
        {children}
      </Container>
    </Box>
  );
}
