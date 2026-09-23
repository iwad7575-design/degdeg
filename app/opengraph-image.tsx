import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";

// Node runtime (not the default Edge) so fs.readFileSync can embed the
// existing Degdeg mark from public/ into the generated image.
export const runtime = "nodejs";

export const alt = "Degdeg — Climate–Health Early Warning for Eastern and Southern Africa";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const iconPath = join(process.cwd(), "public/logos/icon-512.png");
  const iconDataUri = `data:image/png;base64,${readFileSync(iconPath).toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 28,
          backgroundColor: "#0b2545",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders its own image pipeline, not next/image, so this <img> never hits the browser LCP path the rule is protecting */}
        <img src={iconDataUri} width={130} height={130} style={{ borderRadius: "9999px" }} alt="" />
        <div style={{ display: "flex", fontSize: 76, fontWeight: 700, color: "#ffffff", letterSpacing: -1 }}>
          Degdeg
        </div>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 600, color: "#2fbf9e" }}>
          Climate–Health Early Warning for Eastern and Southern Africa
        </div>
        <div style={{ display: "flex", fontSize: 22, fontWeight: 400, color: "#9fb4c7" }}>
          Ethiopia · Kenya · Uganda · South Africa · AHRI AI Innovation Lab
        </div>
      </div>
    ),
    { ...size },
  );
}
