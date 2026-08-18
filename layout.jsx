import "../styles/globals.css";

export const metadata = {
  title: "F57 · Informe Semanal — TELECOM",
  description: "Asistente para generar el Informe Semanal de Seguimiento y Ejecución del Proyecto (F57)",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
