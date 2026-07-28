import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import { AdvisorChat } from "@/components/advisor/AdvisorChat";

export default function AdvisorPage() {
  return (
    <LanguageProvider>
      <AdvisorChat />
    </LanguageProvider>
  );
}
