"use client"

import { forwardRef } from "react"
import { certificadosInea } from "./certificados-inea"
import type { DadosTecnicosVetores } from "./vetores-form"
import { DOCUMENTO_PRAGA_LABELS, type PragaAlvo } from "./pragas-vetores"
import type { ConsumoItem } from "./consumo-estoque-card"
import { getVetoresPrintDensityClass } from "./vetores-print-density"

// Empresa Info (mock - pode vir de configurações do sistema)
const empresaInfo = {
  nome: "Higiene Disque Higienizacoes Ltda",
  endereco: "Av Sao Gualter, 200, lote 71 B - Piratininga",
  cidadeUf: "Niteroi - RJ - Cep.: 24355-010",
  telefones: "(21)2626-3000 - (21)2625-3233",
  email: "contato@higienedisque.com.br",
  site: "www.higienedisque.com.br",
  cnpj: "36.490.092/0001-82",
  licencaAmbiental: "IN00457009",
  validadeLicenca: "08/2030",
  codigoInea: "UN63.01.01.87",
}

function getDocumentoLabel(cpfCnpj: string): string {
  const digitos = (cpfCnpj || "").replace(/\D/g, "")
  return digitos.length > 11 ? "CNPJ" : "CPF"
}

const pragaLabels = DOCUMENTO_PRAGA_LABELS

type ClienteInfo = {
  nome: string
  nomeFantasia?: string
  cpfCnpj: string
  telefone: string
  email: string
  tipoAtividade?: string
}

type LocalInfo = {
  endereco: string
  bairro: string
  cidade: string
  estado: string
  cep: string
}

type OSDocumentVetoresProps = {
  osNumber: string
  cliente: ClienteInfo
  local: LocalInfo
  dadosTecnicos: DadosTecnicosVetores
  dataServico: string
  tecnicoResponsavel?: string
  registroTecnico?: string
  consumos?: ConsumoItem[]
  veiculo?: string
  showDeclaracaoCupim?: boolean
  descricaoServico?: string
}

const osVetoresA4Styles = `
  .os-a4-page {
    font-size: 13px;
    line-height: 1.24;
  }
  .os-a4-page .text-\\[8px\\] {
    font-size: 10px !important;
  }
  .os-a4-page .text-\\[9px\\] {
    font-size: 11px !important;
  }
  .os-a4-page .text-\\[10px\\],
  .os-a4-page .text-xs {
    font-size: 12px !important;
  }
  .os-a4-page .text-sm {
    font-size: 13px !important;
  }
  .os-a4-page .text-lg {
    font-size: 20px !important;
  }
  .os-a4-page table {
    font-size: 11px;
  }
  .os-a4-page th,
  .os-a4-page td {
    line-height: 1.22;
  }
  .os-a4-page.p-6 {
    padding: 16px !important;
  }
  .os-a4-page .p-1 {
    padding: 2.4px !important;
  }
  .os-a4-page .p-2 {
    padding: 4px !important;
  }
  .os-a4-page .py-1 {
    padding-top: 1.6px !important;
    padding-bottom: 1.6px !important;
  }
  .os-a4-page .py-2 {
    padding-top: 2.4px !important;
    padding-bottom: 2.4px !important;
  }
  .os-a4-page .mb-4 {
    margin-bottom: 5.6px !important;
  }
  .os-a4-page .mb-2 {
    margin-bottom: 3.2px !important;
  }
  .os-a4-page .mb-8 {
    margin-bottom: 3px !important;
  }
  .os-a4-page .mt-1 {
    margin-top: 2.4px !important;
  }
  .os-a4-page .mt-2 {
    margin-top: 1.6px !important;
  }
  .os-a4-page .mt-4 {
    margin-top: 2.5px !important;
  }
  .os-a4-page .space-y-1 > * + * {
    margin-top: 2.4px !important;
  }
  .os-a4-page .leading-tight {
    line-height: 1.15 !important;
  }
  .os-a4-page .min-h-\\[40px\\] {
    min-height: 18px !important;
  }
  .os-a4-page .min-h-\\[60px\\] {
    min-height: 24px !important;
  }
  .os-a4-page .w-24 {
    width: 80px !important;
  }
  .os-a4-page .h-16 {
    height: 48px !important;
  }
  .os-a4-page.os-vetores-dense {
    font-size: 12px;
    line-height: 1.16;
  }
  .os-a4-page.os-vetores-dense.p-6 {
    padding: 12px !important;
  }
  .os-a4-page.os-vetores-dense .mb-4 {
    margin-bottom: 2px !important;
  }
  .os-a4-page.os-vetores-dense .p-2 {
    padding: 2px !important;
  }
  .os-a4-page.os-vetores-dense .os-vetores-products th,
  .os-a4-page.os-vetores-dense .os-vetores-products td {
    font-size: 9px !important;
    line-height: 1.08 !important;
    padding: 1px !important;
  }
  .os-a4-page.os-vetores-dense .os-vetores-consumer {
    font-size: 8.5px !important;
    line-height: 1.08 !important;
  }
  .os-a4-page .os-vetores-signatures {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .os-a4-page.os-vetores-dense .os-vetores-signature-space-primary {
    margin-top: 10px !important;
  }
  .os-a4-page.os-vetores-dense .os-vetores-signature-space-secondary {
    margin-top: 8px !important;
  }
`

export const OSDocumentVetores = forwardRef<HTMLDivElement, OSDocumentVetoresProps>(
  ({ osNumber, cliente, local, dadosTecnicos, dataServico, tecnicoResponsavel, registroTecnico, consumos = [], veiculo, showDeclaracaoCupim = false, descricaoServico = "" }, ref) => {
    const densityClass = getVetoresPrintDensityClass(dadosTecnicos.produtos.length)
    return (
      <>
        <style>{osVetoresA4Styles}</style>
        <div ref={ref} className={`os-a4-page ${densityClass} bg-white text-black p-6 mx-auto text-[13px] print:text-[13px]`} style={{ fontFamily: 'Arial, sans-serif' }}>
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-black pb-4 mb-4">
            <div className="flex items-center gap-4">
              <img src="/images/higiene-disque-logo.png" alt="Higiene Disque" className="w-24 h-16 object-contain" />
              <div>
                <h1 className="font-bold text-sm">{empresaInfo.nome}</h1>
                <p className="text-[10px]">{empresaInfo.endereco}</p>
                <p className="text-[10px]">{empresaInfo.cidadeUf}</p>
                <p className="text-[10px]">Telefones.: {empresaInfo.telefones}</p>
                <p className="text-[10px]">{empresaInfo.email}</p>
                <p className="text-[10px]">{empresaInfo.site}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-bold text-green-700">Controle de Vetores e Pragas Urbanas</p>
              <div className="mt-2 border-2 border-black p-2">
                <p className="font-bold text-center">COMPROVANTE DE EXECUCAO DE SERVICOS</p>
                <p className="text-center text-lg font-bold text-red-600">N {osNumber}</p>
              </div>
            </div>
          </div>

          {/* Informacoes da Empresa Especializada */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              INFORMACOES DA EMPRESA ESPECIALIZADA
            </div>
            <div className="grid grid-cols-5 text-[10px]">
              <div className="border-r border-black p-1">
                <p className="font-bold">Licenca Ambiental (LAS/LO)</p>
                <p>{empresaInfo.licencaAmbiental}</p>
              </div>
              <div className="border-r border-black p-1">
                <p className="font-bold">Validade (LAS/LO)</p>
                <p>{empresaInfo.validadeLicenca}</p>
              </div>
              <div className="border-r border-black p-1">
                <p className="font-bold">CTA Nº</p>
                <p>{certificadosInea.pragas.numero}</p>
              </div>
              <div className="border-r border-black p-1">
                <p className="font-bold">Validade (CTA)</p>
                <p>{certificadosInea.pragas.validade}</p>
              </div>
              <div className="p-1">
                <p className="font-bold">Codigo INEA</p>
                <p>{empresaInfo.codigoInea}</p>
              </div>
            </div>
            <div className="border-t border-black p-1 text-[10px]">
              <span className="font-bold">CNPJ: </span>
              <span>{empresaInfo.cnpj}</span>
            </div>
          </div>

          {/* Informacoes do Cliente */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              INFORMACOES DO CLIENTE
            </div>
            <div className="p-2 space-y-1 text-[10px]">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="font-bold">Nome: </span>
                  <span>{cliente.nome}</span>
                </div>
                <div>
                  <span className="font-bold">Nome Fantasia: </span>
                  <span>{cliente.nomeFantasia || "-"}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="font-bold">Tipo Atividade: </span>
                  <span>{cliente.tipoAtividade || "Não informado"}</span>
                </div>
                <div>
                  <span className="font-bold">{getDocumentoLabel(cliente.cpfCnpj)}: </span>
                  <span>{cliente.cpfCnpj}</span>
                </div>
              </div>
              <div>
                <span className="font-bold">Endereco: </span>
                <span>{local.endereco}</span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <span className="font-bold">Bairro: </span>
                  <span>{local.bairro}</span>
                </div>
                <div>
                  <span className="font-bold">Cidade/UF: </span>
                  <span>{local.cidade} / {local.estado}</span>
                </div>
                <div>
                  <span className="font-bold">C.E.P: </span>
                  <span>{local.cep}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="font-bold">Telefones: </span>
                  <span>{cliente.telefone}</span>
                </div>
                <div>
                  <span className="font-bold">E-Mail: </span>
                  <span>{cliente.email}</span>
                </div>
              </div>
              <div>
                <span className="font-bold">Veiculo associado: </span>
                <span>{veiculo || "-"}</span>
              </div>
            </div>
          </div>

          {/* Vetor(es) ou Praga(s) Urbana(s) Controlada(s) */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              VETOR(ES) OU PRAGA(S) URBANA(S) CONTROLADA(S)
            </div>
            <div className="p-2 flex flex-wrap gap-4 text-[10px]">
              {dadosTecnicos.pragasAlvo.map((praga) => (
                <span key={praga} className="font-bold">
                  {pragaLabels[praga]}
                </span>
              ))}
            </div>
          </div>

          {/* Atividade Desenvolvida */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              ATIVIDADE DESENVOLVIDA
            </div>
            <div className="p-2 text-[10px]">
              <div className="flex gap-8">
                <label className="flex items-center gap-2">
                  <span className={`w-4 h-4 border border-black inline-flex items-center justify-center ${dadosTecnicos.tipoAtividade === "nao_quimico" ? "bg-black" : ""}`}>
                    {dadosTecnicos.tipoAtividade === "nao_quimico" && <span className="text-white text-[8px]">X</span>}
                  </span>
                  CONTROLE NAO QUIMICO
                </label>
                <label className="flex items-center gap-2">
                  <span className={`w-4 h-4 border border-black inline-flex items-center justify-center ${dadosTecnicos.tipoAtividade === "quimico" ? "bg-black" : ""}`}>
                    {dadosTecnicos.tipoAtividade === "quimico" && <span className="text-white text-[8px]">X</span>}
                  </span>
                  CONTROLE QUIMICO
                </label>
              </div>
            </div>
          </div>

          {/* Descricao dos Servicos */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              DESCRICAO DOS SERVICOS
            </div>
            <div className="p-2 min-h-[40px] text-[10px]">
              {dadosTecnicos.descricaoServico.trim() || descricaoServico.trim() || "-"}
            </div>
          </div>

          {/* Produtos Quimicos e Equipamentos */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black text-[9px]">
              PRODUTOS QUIMICOS E EQUIPAMENTOS EMPREGADOS (INSTRUCOES NO VERSO)
            </div>
            <table className="os-vetores-products w-full text-[9px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border-r border-b border-black p-1 text-left">Codigo INEA</th>
                  <th className="border-r border-b border-black p-1 text-left">Principio Ativo</th>
                  <th className="border-r border-b border-black p-1 text-left">Grupo Quimico</th>
                  <th className="border-r border-b border-black p-1 text-left">Concentracao Uso (%)</th>
                  <th className="border-r border-b border-black p-1 text-left">Diluente</th>
                  <th className="border-r border-b border-black p-1 text-left">Quantidade Total (l/g)</th>
                  <th className="border-r border-b border-black p-1 text-left">Praga(s) Alvo</th>
                  <th className="border-b border-black p-1 text-left">Equipamento</th>
                </tr>
              </thead>
              <tbody>
                {dadosTecnicos.produtos.length > 0 ? (
                  dadosTecnicos.produtos.map((produto, index) => (
                    <tr key={produto.id}>
                      <td className="border-r border-b border-black p-1">{String(index + 1).padStart(3, '0')}</td>
                      <td className="border-r border-b border-black p-1">{produto.principioAtivo || "-"}</td>
                      <td className="border-r border-b border-black p-1">{produto.produto || "-"}</td>
                      <td className="border-r border-b border-black p-1">{produto.concentracao || "-"}</td>
                      <td className="border-r border-b border-black p-1">{produto.diluicao || "-"}</td>
                      <td className="border-r border-b border-black p-1">{produto.quantidade || "-"}</td>
                      <td className="border-r border-b border-black p-1">
                        {produto.pragaAlvo ? pragaLabels[produto.pragaAlvo as PragaAlvo] || produto.pragaAlvo : "-"}
                      </td>
                      <td className="border-b border-black p-1">{produto.equipamento || "-"}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="p-2 text-center text-gray-500">
                      Nenhum produto cadastrado
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Informacoes ao Consumidor */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              INFORMACOES AO CONSUMIDOR
            </div>
            <div className="os-vetores-consumer p-2 text-[9px] leading-tight">
              <p>
                A GARANTIA DE ASSISTENCIA TECNICA (GAT) e uma expressao utilizada pelas empresas de
                controle de pragas para definir o prazo de compromisso com o cliente pelos servicos prestados.
              </p>
              <p className="mt-1">
                A GAT foi estabelecida pelo mercado com base em experiencias tecnicas agregadas as caracteristicas biologicas e
                comportamentais do vetor ou da praga-alvo, do efeito residual dos produtos quimicos utilizados, das condicoes fisicas e
                ambientais do local que sofreu a acao de controle e da metodologia de aplicacao. Veja os prazos da GAT no verso.
              </p>
              <p className="mt-1">
                As aplicacoes espaciais de inseticidas para controle de mosquitos de importancia em Saude Publica, por Ultra Baixo
                Volume (UBV) ou por Termonebulizadores (FOG) somente poderao ser praticadas nas areas externas das edificacoes e
                como metodologia complementar as demais acoes de controle. Essas aplicacoes deverao ser realizadas,
                exclusivamente, nas primeiras horas da manha ou nos finais de tarde, de acordo com o periodo de atividade da especie-alvo.
              </p>
            </div>
          </div>

          {/* Medidas Preventivas e/ou Corretivas */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              MEDIDAS PREVENTIVAS E/OU CORRETIVAS
            </div>
            <table className="w-full text-[10px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border-r border-b border-black p-1 text-left w-1/4">PRAGA ALVO</th>
                  <th className="border-b border-black p-1 text-left">DESCRICAO</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border-r border-black p-2 align-top">
                    {dadosTecnicos.pragasAlvo.map((praga) => pragaLabels[praga]).join(", ")}
                  </td>
                  <td className="p-2 min-h-[60px]">
                    {dadosTecnicos.medidasPreventivas || "-"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Produtos e Materiais Consumidos (OS Vetores) */}
          <div className="border border-black mb-4">
            <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
              PRODUTOS E MATERIAIS CONSUMIDOS (OS VETORES)
            </div>
            <div className="p-2 text-[10px]">
              {consumos.length > 0 ? (
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border-r border-b border-black p-1 text-left">Produto</th>
                      <th className="border-r border-b border-black p-1 text-left">Categoria</th>
                      <th className="border-r border-b border-black p-1 text-right">Quantidade</th>
                      <th className="border-b border-black p-1 text-left">Unidade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consumos.map((consumo, index) => (
                      <tr key={consumo.id || index}>
                        <td className="border-r border-b border-black p-1">{consumo.produtoNome}</td>
                        <td className="border-r border-b border-black p-1">{consumo.categoria}</td>
                        <td className="border-r border-b border-black p-1 text-right">{consumo.quantidade}</td>
                        <td className="border-b border-black p-1">{consumo.unidade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-gray-500 text-center py-2">Nenhum consumo registrado.</p>
              )}
            </div>
          </div>
          {showDeclaracaoCupim && (
            <div className="border border-black mb-4">
              <div className="bg-gray-200 px-2 py-1 font-bold border-b border-black">
                DECLARACAO PARA ASSINATURA DO CLIENTE - TRATAMENTO DE CUPIM
              </div>
              <div className="p-2 text-[10px] leading-tight">
                <p>
                  Declaro que fui orientado(a) sobre os cuidados necessarios apos o tratamento de cupim,
                  incluindo tempo de reentrada, ventilacao do ambiente e manutencao preventiva para evitar reinfestacao.
                </p>
                <p className="mt-2 font-bold">Assinatura do cliente: _______________________________________</p>
              </div>
            </div>
          )}
          {/* Assinaturas */}
          <div className="os-vetores-signatures border border-black">
            <div className="grid grid-cols-3 text-[10px]">
              <div className="border-r -mr-20 border-black p-2 text-center">
                <p className="font-bold border-black ">CLIENTE</p>
                <div className="border-t -mr-1 -ml-1 border-black pt-1">
                  <p>Recebi a presente ordem de serviço e a relação de medidas preventivas necessárias em anexo.</p>
                  <div className="os-vetores-signature-space-primary border-b ml-1 mr-1 border-black" style={{ marginTop: 22 }} />
                  <p className="text-[9px]">Assinatura</p>
                  <div className="os-vetores-signature-space-secondary border-b ml-1 mr-1 border-black" style={{ marginTop: 18 }} />
                  <p className="text-[9px]">Nome Legivel</p>
                </div>
              </div>
              <div className=" border-black p-2 text-center">
                <p className="font-bold -mr-26 ml-19">TECNICO RESPONSAVEL</p>
                <div className="os-vetores-signature-space-primary border-b -mr-26 ml-19 border-black" style={{ marginTop: 0 }} />
                <p className="mt-1 -mr-26 ml-19">{tecnicoResponsavel || dadosTecnicos.tecnicoResponsavel || "-"}</p>
                <p className="text-[9px] mt-2 ml-19 -mr-26">{registroTecnico || dadosTecnicos.registroTecnico || "-"}</p>
                <div className="border-t border-black ml-19 -mr-26 mt-7">
                  <p className="font-bold mt-[10px] text-[17px] whitespace-nowrap">DATA SERVIÇO: {dataServico}</p>
                </div>
              </div>
              <div className="p-2 border-l border-black ml-25  text-center">
                <p className="font-bold mb-2 border-b border-black -ml-1 -mr-1">APLICADOR</p>
                <p className="mt-4 ">{dadosTecnicos.aplicador || "-"}</p>
              </div>
            </div>
          </div>
        </div>
      </>
    )
  }
)

OSDocumentVetores.displayName = "OSDocumentVetores"




