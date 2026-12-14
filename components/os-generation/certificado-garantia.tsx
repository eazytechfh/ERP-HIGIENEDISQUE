"use client"

import { forwardRef } from "react"
import { certificadosInea } from "./certificados-inea"
import { getCertificadoVetoresDensity } from "./certificado-vetores-density"

const empresaInfo = {
  nome: "Higiene Disque Higienizacoes Ltda",
  endereco: "Av Sao Gualter, 200, lote 71 B - Piratininga",
  cidadeUf: "Niteroi - RJ - Cep.: 24355-010",
  telefones: "(21)2626-3000  -  (21)2625-3233",
  email: "contato@higienedisque.com.br",
  site: "www.higienedisque.com.br",
  codigoInea: "UN63.01.01.87",
}

const certificadoLogoQrSrc = "/images/higiene-disque-certificado-logo-qr.png"

export type CertificadoGarantiaVetor = {
  vetor: string
  garantia: string
  vencimento: string
}

export type CertificadoGarantiaData = {
  tipoServico?: "pragas" | "limpeza" | "gordura"
  osNumber: string
  dataServico: string
  cliente: string
  pedido?: string
  endereco: string
  bairro: string
  cidade: string
  estado: string
  cep: string
  cpfCnpj: string
  identidade?: string
  vetores: CertificadoGarantiaVetor[]
  localEmissao: string
  dataEmissaoExtenso: string
  responsavel?: string
  observacoes?: string
}

const certificadoTextos = {
  pragas: {
    descricaoServico: "CERTIFICAMOS QUE EXECUTAMOS O(S) SERVIÇO(S) DE DESINSETIZAÇÃO ABAIXO DESCRIMINADO(S)",
    colunas: ["Vetor", "Garantia", "Vencimento"],
  },
  limpeza: {
    descricaoServico: "CERTIFICAMOS QUE EXECUTAMOS O(S) SERVIÇO(S) DE LIMPEZA E HIGIENIZAÇÃO DE RESERVATÓRIOS DE ÁGUA ABAIXO DESCRIMINADO(S)",
    colunas: ["Item", "Garantia", "Vencimento"],
  },
  gordura: {
    descricaoServico: "CERTIFICAMOS QUE EXECUTAMOS O(S) SERVIÇO(S) DE LIMPEZA DE CAIXA DE GORDURA ABAIXO DESCRIMINADO(S)",
    colunas: ["Item", "Garantia", "Vencimento"],
  },
} as const

type CertificadoGarantiaProps = {
  data: CertificadoGarantiaData
  pageBreakBefore?: boolean
}

function getDocumentoLabel(cpfCnpj: string): string {
  const digitos = (cpfCnpj || "").replace(/\D/g, "")
  return digitos.length > 11 ? "C.N.P.J" : "C.P.F"
}

export const CertificadoGarantia = forwardRef<HTMLDivElement, CertificadoGarantiaProps>(
  ({ data, pageBreakBefore = false }, ref) => {
    const tipoServico = data.tipoServico || "pragas"
    const textos = certificadoTextos[tipoServico]
    const cta = tipoServico === "gordura" ? undefined : certificadosInea[tipoServico]
    const vetoresTableDensity = getCertificadoVetoresDensity(data.vetores.length)
    const vetorRowStyle = {
      height: `${vetoresTableDensity.rowHeightMm}mm`,
      padding: `${vetoresTableDensity.paddingVerticalMm}mm 2mm`,
    }
    return (
      <div
        ref={ref}
        className="certificado-a5-page bg-white text-black mx-auto"
        style={{
          width: "210mm",
          height: "148mm",
          padding: "4mm",
          fontFamily: "Arial, sans-serif",
          fontSize: "9px",
          lineHeight: 1.2,
          overflowWrap: "anywhere",
          pageBreakBefore: pageBreakBefore ? "always" : "auto",
        }}
      >
        <table style={sheetTableStyle}>
          <tbody>
            <tr>
              <td colSpan={5} style={{ ...cellStyle, padding: "1mm 3mm 0.5mm" }}>
                <div style={{ display: "grid", gridTemplateColumns: "46% 1fr", alignItems: "center", gap: "1.5%" }}>
                  <img
                    src={certificadoLogoQrSrc}
                    alt="Higiene Disque e QR Code"
                    style={{
                      width: "100%",
                      height: "auto",
                      objectFit: "contain",
                      objectPosition: "left center",
                      display: "block",
                    }}
                  />
                  <div style={{ textAlign: "right", fontSize: "1em", lineHeight: 1.15 }}>
                    <div className="certificate-company-title" style={{ fontSize: "1.25em", fontWeight: 700 }}>Higiene Disque Higienizações Ltda</div>
                    <div>Av São Gualter, 200, lote 71 B - Piratininga</div>
                    <div>Niterói - RJ - Cep.: 24355-010</div>
                    <div>Telefones.: (21)2626-3000 - (21)2625-3233</div>
                    <div>contato@higienedisque.com.br</div>
                    <div>www.higienedisque.com.br</div>
                  </div>
                </div>
              </td>
            </tr>
            <tr>
              <td colSpan={5} style={{ ...cellStyle, padding: "0.5mm 0", textAlign: "center", fontWeight: 700, fontSize: "1.6em" }}>
                CERTIFICADO DE GARANTIA
              </td>
            </tr>
            <tr>
              <InfoHeaderCell label="Código INEA" value={empresaInfo.codigoInea} />
              <InfoHeaderCell label="CTA Nº" value={cta?.numero ?? "—"} />
              <InfoHeaderCell label="Validade (CTA)" value={cta?.validade ?? "—"} />
              <InfoHeaderCell label="Data Serviço" value={data.dataServico} />
              <InfoHeaderCell label="Ordem Serviço" value={data.osNumber} />
            </tr>
            <tr>
              <td colSpan={5} style={{ ...cellStyle, padding: "0.6mm 1.5mm", fontSize: "0.78em" }}>
                <div style={{ display: "grid", gridTemplateColumns: "20% 1fr 20% 20%", rowGap: "1mm", columnGap: "1%", alignItems: "center", lineHeight: 1.2 }}>
                  <LabeledValue label="Cliente" value={data.cliente} wide />
                  <div style={{ fontWeight: 700, textAlign: "right" }}>Nº Pedido :</div>
                  <div>{data.pedido || ""}</div>

                  <LabeledValue label="Endereço" value={data.endereco} wide />
                  <div />
                  <div />

                  <LabeledValue label="Bairro" value={data.bairro} />
                  <LabeledValue label="Cidade" value={data.cidade} />
                  <LabeledValue label="Estado" value={data.estado} />
                  <LabeledValue label="C.E.P" value={data.cep || ""} />

                  <LabeledValue label={getDocumentoLabel(data.cpfCnpj)} value={data.cpfCnpj || ""} wide />
                  <LabeledValue label="Identidade" value={data.identidade || ""} wide />
                </div>
              </td>
            </tr>
            <tr>
              <td colSpan={5} style={{ ...cellStyle, padding: "1.2mm 1.4mm", textAlign: "center", fontWeight: 700, fontSize: "1em" }}>
                {textos.descricaoServico}
              </td>
            </tr>
            <tr>
              <td colSpan={5} style={{ ...cellStyle, padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: "0.85em" }}>
                  <thead>
                    <tr>
                      <th style={{ ...innerThStyle, width: "50%" }}>{textos.colunas[0]}</th>
                      <th style={{ ...innerThStyle, width: "25%" }}>{textos.colunas[1]}</th>
                      <th style={{ ...innerThStyle, width: "25%", borderRight: 0 }}>{textos.colunas[2]}</th>
                    </tr>
                  </thead>
                  <tbody style={{ fontSize: `${vetoresTableDensity.fontSizeEm}em`, lineHeight: 1.05 }}>
                    {data.vetores.map((item, index) => (
                      <tr key={`${item.vetor}-${index}`}>
                        <td style={{ ...innerTdStyle, ...vetorRowStyle }}>{item.vetor}</td>
                        <td style={{ ...innerTdStyle, ...vetorRowStyle, textAlign: "center" }}>{item.garantia}</td>
                        <td style={{ ...innerTdStyle, ...vetorRowStyle, textAlign: "center", borderRight: 0 }}>{item.vencimento}</td>
                      </tr>
                    ))}
                    {Array.from({ length: Math.max(0, 3 - data.vetores.length) }).map((_, index) => (
                      <tr key={`empty-${index}`}>
                        <td style={innerTdStyle}>&nbsp;</td>
                        <td style={innerTdStyle}>&nbsp;</td>
                        <td style={{ ...innerTdStyle, borderRight: 0 }}>&nbsp;</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </td>
            </tr>
            <tr>
              <td colSpan={5} style={{ ...cellStyle, padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: "0.85em" }}>
                  <tbody>
                    <tr>
                      <td style={{ width: "50%", padding: "1mm 3mm 1.5mm", verticalAlign: "top", borderRight: "2px solid #111" }}>
                        <div style={{ textAlign: "center", fontWeight: 700, marginBottom: "0.6mm" }}>Observações</div>
                        <div style={{ whiteSpace: "pre-wrap", minHeight: "9mm" }}>{data.observacoes || "-"}</div>
                      </td>
                      <td style={{ width: "50%", padding: "1.5mm 3mm 1.5mm", textAlign: "center", verticalAlign: "bottom" }}>
                        <div style={{ fontWeight: 700, marginBottom: "3mm" }}>
                          {data.localEmissao}, {data.dataEmissaoExtenso}
                        </div>
                        <div style={{ borderTop: "1px solid #777", width: "72%", margin: "0 auto 1mm" }} />
                        <div style={{ fontWeight: 700, fontSize: "0.893em" }}>Higiene Disque Higienizações Ltda</div>
                        <div style={{ fontSize: "0.773em" }}>Rachel Dantas</div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  },
)

CertificadoGarantia.displayName = "CertificadoGarantia"

export const CertificadoGarantiaPaginado = forwardRef<HTMLDivElement, CertificadoGarantiaProps>(
  ({ data, pageBreakBefore = false }, ref) => {
    return (
      <div ref={ref}>
        {/* Mantemos o nome publico do componente para compatibilidade, mas o
            certificado agora sempre recebe todos os vetores em uma folha. */}
        <CertificadoGarantia data={data} pageBreakBefore={pageBreakBefore} />
      </div>
    )
  },
)

CertificadoGarantiaPaginado.displayName = "CertificadoGarantiaPaginado"

const sheetTableStyle = {
  width: "100%",
  height: "100%",
  borderCollapse: "collapse" as const,
  tableLayout: "fixed" as const,
  border: "2px solid #111",
}

const cellStyle = {
  border: "1px solid #111",
  color: "#000",
}

const innerThStyle = {
  borderRight: "2px solid #111",
  borderBottom: "2px solid #111",
  padding: "0.5mm 1.4mm",
  textAlign: "center" as const,
  fontWeight: 700,
}

const innerTdStyle = {
  borderRight: "2px solid #111",
  padding: "0.4mm 2mm",
  height: "3.5mm",
}

function InfoHeaderCell({ label, value }: { label: string; value: string }) {
  return (
    <td style={{ ...cellStyle, padding: "0.5mm 1.4mm", textAlign: "center", height: "7.5mm" }}>
      <div style={{ fontSize: "1em", fontWeight: 700, marginBottom: "0.5mm" }}>{label}</div>
      <div style={{ fontSize: "1.05em" }}>{value}</div>
    </td>
  )
}

function LabeledValue({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className="certificate-client-field" style={wide ? { gridColumn: "span 2" } : undefined}>
      <strong>{label} :</strong>&nbsp;&nbsp;&nbsp;{value}
    </div>
  )
}
