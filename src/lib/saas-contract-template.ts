import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface SaasContractData {
  // Contratante
  contratanteRazao: string;
  contratanteCnpj: string;
  contratanteEndereco: string;
  contratanteRepresentante: string;
  contratanteCpf: string;
  // Contratada
  contratadaRazao: string;
  contratadaCnpj: string;
  contratadaQualificacao: string;
  // Gerais
  softwareNome: string;
  cidade: string;
  dataTexto: string;
  foro: string;
}

export const DEFAULT_SAAS_CONTRACT: SaasContractData = {
  contratanteRazao: "SKYLINK LTDA",
  contratanteCnpj: "62.100.089/0001-15",
  contratanteEndereco:
    "Rua Daisy Blume de Almeida, nº 1, Edifício Golden Tower, sala 416, bairro Renascença, CEP 65075-380, São Luís",
  contratanteRepresentante: "Sr. Jieqing Liu",
  contratanteCpf: "238.085.138-70",
  contratadaRazao: "NEYLLON CHARLIS PEREIRA DIAS",
  contratadaCnpj: "65.706.260/0001-22",
  contratadaQualificacao:
    "pessoa jurídica de direito privado, constituída na condição de Microempreendedor Individual (MEI), com atividade econômica principal CNAE nº 9511-8/00 – Reparação e manutenção de computadores e equipamentos periféricos",
  softwareNome: "Gestor Routiner",
  cidade: "São Luís",
  dataTexto: "_____ de __________________ de 2026",
  foro: "São Luís",
};

type Block = { type: "h1" | "h2" | "p"; text: string };

export function buildSaasContractBlocks(d: SaasContractData): Block[] {
  const B: Block[] = [];
  const h1 = (text: string) => B.push({ type: "h1", text });
  const h2 = (text: string) => B.push({ type: "h2", text });
  const p = (text: string) => B.push({ type: "p", text });

  h1(
    "INSTRUMENTO PARTICULAR DE CONTRATO DE PRESTAÇÃO DE SERVIÇOS, LICENCIAMENTO DE USO DE SOFTWARE, MANUTENÇÃO, SUPORTE E CESSÃO LIMITADA DE DIREITO DE USO (SaaS)"
  );

  p("Pelo presente instrumento particular e na melhor forma de direito, as partes abaixo qualificadas:");
  p("De um lado,");
  p(
    `${d.contratanteRazao}, inscrita no CNPJ sob o nº ${d.contratanteCnpj}, com sede na ${d.contratanteEndereco}, neste ato representada, na forma de seus atos constitutivos, por ${d.contratanteRepresentante}, inscrito no CPF sob o nº ${d.contratanteCpf}, doravante denominada simplesmente “CONTRATANTE”;`
  );
  p("e, de outro lado,");
  p(
    `${d.contratadaRazao}, ${d.contratadaQualificacao}, inscrita no CNPJ sob o nº ${d.contratadaCnpj}, doravante denominada simplesmente “CONTRATADA”;`
  );
  p(
    "têm entre si justo e contratado o presente Contrato de Prestação de Serviços, Licenciamento de Uso de Software, Manutenção, Suporte e Evolução Tecnológica em Modelo SaaS (Software as a Service), que será regido pelas cláusulas e condições abaixo:"
  );

  h2("CLÁUSULA PRIMEIRA – DO OBJETO");
  p(
    `1.1. O presente contrato tem por objeto a prestação contínua, pela CONTRATADA, de serviços técnicos especializados consistentes no licenciamento de uso, disponibilização, manutenção, suporte, atualização, evolução e operacionalização do software denominado “${d.softwareNome}”, disponibilizado em ambiente digital sob modelo SaaS (Software as a Service).`
  );
  p(
    "1.2. O sistema objeto deste contrato consiste em plataforma integrada de gestão empresarial e contábil destinada à automação, organização e gerenciamento de processos operacionais, administrativos, fiscais, financeiros, contábeis e documentais, com a função de gerenciar de forma completa os processos de escritórios de contabilidade, eliminando dependência de memória humana, reduzindo erros operacionais e garantindo organização, controle e continuidade das rotinas."
  );
  p("1.3. Constituem funcionalidades gerais da plataforma, dentre outras:");
  p("I – gestão de tarefas e fluxos operacionais;");
  p("II – controle financeiro, incluindo contas a pagar, contas a receber, DRE e relatórios;");
  p("III – emissão, armazenamento e gerenciamento documental;");
  p("IV – dashboards gerenciais;");
  p("V – portal do cliente;");
  p("VI – gestão de estoque, logística e vendas;");
  p("VII – controle de usuários e permissões;");
  p("VIII – integrações com APIs e plataformas terceiras;");
  p("IX – funcionalidades de automação operacional e comunicação sistêmica.");
  p(
    "1.4. O objeto contratual possui natureza continuada, evolutiva e tecnológica, caracterizando obrigação de meio, e não obrigação de resultado específico."
  );
  p(
    "1.5. A CONTRATADA poderá promover atualizações, melhorias, modificações estruturais, evoluções técnicas e adequações legais no sistema independentemente de autorização prévia da CONTRATANTE, desde que não haja supressão injustificada de funcionalidades essenciais contratadas."
  );

  h2("CLÁUSULA SEGUNDA – DA NATUREZA JURÍDICA DA RELAÇÃO");
  p(
    "2.1. O presente contrato possui natureza exclusivamente civil e empresarial, inexistindo entre as partes qualquer vínculo empregatício, societário, associativo, previdenciário, representativo ou relação de subordinação jurídica."
  );
  p(
    "2.2. A CONTRATADA exercerá suas atividades com plena autonomia técnica, administrativa, operacional e financeira, utilizando meios próprios, infraestrutura própria, equipamentos próprios e organização independente."
  );
  p(
    "2.3. Não haverá controle de jornada, pessoalidade, habitualidade subordinada ou exclusividade, inexistindo os requisitos previstos nos arts. 2º e 3º da CLT."
  );
  p(
    "2.4. A eventual troca de informações operacionais, alinhamentos técnicos ou acompanhamento de demandas não caracterizará ingerência funcional ou subordinação hierárquica."
  );

  h2("CLÁUSULA TERCEIRA – DA LICENÇA DE USO");
  p(
    `3.1. A CONTRATADA concede à CONTRATANTE licença de uso limitada, onerosa, revogável, intransferível, não exclusiva e não definitiva do software “${d.softwareNome}”.`
  );
  p(
    "3.2. A licença concedida restringe-se ao uso operacional da plataforma durante a vigência contratual, vedada qualquer forma de cessão, sublicenciamento, compartilhamento comercial ou exploração econômica por terceiros sem autorização expressa e escrita da CONTRATADA."
  );
  p("3.3. É expressamente vedado à CONTRATANTE:");
  p("I – copiar, reproduzir, modificar, traduzir, adaptar ou distribuir o software;");
  p("II – realizar engenharia reversa, descompilação ou tentativa de acesso ao código-fonte;");
  p("III – remover avisos de propriedade intelectual;");
  p("IV – utilizar o sistema em desconformidade com a legislação;");
  p("V – empregar o software para práticas ilícitas ou violadoras de direitos de terceiros.");
  p(
    "3.4. A violação das disposições desta cláusula autoriza a imediata suspensão do acesso ao sistema, sem prejuízo de indenização por perdas e danos."
  );

  h2("CLÁUSULA QUARTA – DA PROPRIEDADE INTELECTUAL");
  p(
    `4.1. Todos os direitos de propriedade intelectual relacionados ao software “${d.softwareNome}”, incluindo código-fonte, arquitetura sistêmica, algoritmos, APIs, interfaces, documentação técnica, banco de dados, identidade visual, módulos, integrações, melhorias, atualizações e demais ativos tecnológicos permanecem de titularidade exclusiva da CONTRATADA.`
  );
  p(
    "4.2. O presente contrato não implica cessão definitiva de direitos autorais, transferência tecnológica, compartilhamento de titularidade ou aquisição patrimonial do software pela CONTRATANTE."
  );
  p(
    "4.3. As sugestões, solicitações de melhorias ou feedbacks fornecidos pela CONTRATANTE não gerarão qualquer direito de copropriedade intelectual."
  );
  p("4.4. Eventual desenvolvimento exclusivo sob encomenda dependerá de instrumento autônomo e remuneração específica.");
  p(
    "4.5. A CONTRATANTE reconhece que o software poderá permanecer em constante evolução tecnológica, inclusive mediante uso de bibliotecas, APIs, frameworks e serviços terceiros."
  );

  h2("CLÁUSULA QUINTA – DAS OBRIGAÇÕES DA CONTRATADA");
  p("Constituem obrigações da CONTRATADA:");
  p("I – disponibilizar o sistema em condições adequadas de funcionamento;");
  p("II – prestar suporte técnico razoável compatível com a natureza do serviço;");
  p("III – realizar manutenção corretiva, preventiva e evolutiva;");
  p("IV – empregar medidas técnicas razoáveis de segurança da informação;");
  p("V – preservar o sigilo das informações a que tiver acesso;");
  p("VI – comunicar incidentes relevantes de segurança que possam impactar diretamente os dados tratados;");
  p("VII – promover melhorias técnicas compatíveis com a evolução tecnológica do sistema.");
  p(
    "Parágrafo único. A CONTRATADA não garante disponibilidade ininterrupta, absoluta ou integralmente livre de falhas, considerando a própria natureza dos serviços digitais e dependência de infraestrutura tecnológica."
  );

  h2("CLÁUSULA SEXTA – DAS OBRIGAÇÕES DA CONTRATANTE");
  p("Constituem obrigações da CONTRATANTE:");
  p("I – efetuar os pagamentos nos prazos ajustados;");
  p("II – utilizar o sistema de forma lícita e em conformidade com a legislação;");
  p("III – preservar sigilo sobre credenciais de acesso;");
  p("IV – fornecer informações corretas, completas e atualizadas;");
  p("V – responsabilizar-se integralmente pelos dados inseridos na plataforma;");
  p("VI – manter infraestrutura mínima de internet e acesso tecnológico;");
  p("VII – observar integralmente a legislação de proteção de dados pessoais.");

  h2("CLÁUSULA SÉTIMA – DA REMUNERAÇÃO E INADIMPLEMENTO");
  p(
    "7.1. Pela prestação dos serviços, a CONTRATANTE pagará remuneração mensal recorrente conforme plano contratado entre as partes."
  );
  p(
    "7.2. Demandas extraordinárias, integrações específicas, módulos personalizados, customizações exclusivas ou ampliações de escopo poderão ser cobradas separadamente mediante aprovação prévia."
  );
  p("7.3. O inadimplemento sujeitará a CONTRATANTE:");
  p("I – multa moratória de 2% sobre o débito;");
  p("II – juros moratórios de 1% ao mês pro rata die;");
  p("III – correção monetária pelo IPCA;");
  p("IV – suspensão parcial ou integral do acesso após 15 (quinze) dias de atraso;");
  p("V – rescisão contratual automática após 30 (trinta) dias de inadimplemento.");
  p(
    "7.4. Os valores inadimplidos poderão ser levados a protesto, cobrança extrajudicial ou execução judicial, acrescidos de honorários advocatícios e despesas processuais."
  );

  h2("CLÁUSULA OITAVA – DO PRAZO, DA RESCISÃO E DO ENCERRAMENTO OPERACIONAL");
  p(
    "8.1. O presente contrato vigorará por prazo indeterminado, iniciando-se na data de sua assinatura, permanecendo válido enquanto houver utilização da plataforma e prestação regular dos serviços contratados."
  );
  p(
    "8.2. Qualquer das partes poderá rescindir o presente contrato mediante aviso prévio escrito de 30 (trinta) dias, sem necessidade de justificativa, observadas as obrigações pendentes e as disposições relacionadas à transição operacional e tratamento dos dados armazenados na plataforma."
  );
  p("8.3. Constituem hipóteses de rescisão imediata, independentemente de aviso prévio:");
  p("I – descumprimento contratual relevante;");
  p("II – violação de direitos de propriedade intelectual;");
  p("III – utilização ilícita, fraudulenta ou irregular da plataforma;");
  p("IV – violação de obrigações de confidencialidade;");
  p("V – prática de atos que comprometam a segurança da informação, estabilidade ou integridade da plataforma;");
  p("VI – inadimplemento contratual não regularizado em prazo razoável após notificação;");
  p("VII – utilização da plataforma em desacordo com a legislação vigente ou com as disposições deste contrato.");
  p(
    "8.4. Em caso de encerramento contratual, as partes comprometem-se a atuar de forma cooperativa e razoável para viabilizar a adequada transição operacional dos serviços, observadas as limitações técnicas, operacionais e de infraestrutura da CONTRATADA."
  );
  p(
    "8.5. Após a rescisão contratual, a CONTRATANTE poderá manter acesso limitado à plataforma pelo prazo máximo de até 30 (trinta) dias, exclusivamente para consulta, exportação e recuperação das informações armazenadas, desde que inexistam débitos pendentes relacionados ao presente contrato."
  );
  p(
    "8.6. A CONTRATADA poderá prestar suporte técnico mínimo e razoável relacionado à descontinuidade operacional, exportação de dados e orientações gerais de transição, podendo serviços extraordinários de migração, adaptação técnica, integração com terceiros ou suporte avançado serem objeto de contratação específica e remuneração adicional."
  );
  p(
    "8.7. Decorrido o prazo previsto para disponibilização dos dados sem manifestação da CONTRATANTE, a CONTRATADA poderá promover a exclusão definitiva, anonimização ou descarte seguro das informações armazenadas, ressalvadas hipóteses legais de retenção obrigatória."
  );
  p(
    "8.8. A extinção contratual não prejudicará obrigações pendentes, créditos vencidos, deveres de confidencialidade, proteção de dados, propriedade intelectual, responsabilidades anteriores ou demais disposições que, por sua natureza, devam permanecer vigentes após o término da relação contratual."
  );

  h2("CLÁUSULA NONA – DAS INTEGRAÇÕES E SERVIÇOS TERCEIROS");
  p("9.1. O sistema poderá integrar-se a plataformas, APIs, serviços externos e ferramentas de terceiros.");
  p("9.2. A CONTRATADA não responderá por falhas decorrentes de:");
  p("I – indisponibilidade de serviços terceiros;");
  p("II – alterações de APIs externas;");
  p("III – limitações técnicas de plataformas integradas;");
  p("IV – interrupções de telecomunicações ou internet;");
  p("V – falhas de hospedagem externa;");
  p("VI – alterações regulatórias ou fiscais supervenientes.");

  h2("CLÁUSULA DÉCIMA – DA LIMITAÇÃO DE RESPONSABILIDADE");
  p(
    "10.1. A responsabilidade da CONTRATADA limita-se exclusivamente aos danos diretos comprovadamente decorrentes de dolo ou culpa grave."
  );
  p("10.2. A CONTRATADA não responderá, em nenhuma hipótese, por:");
  p("I – lucros cessantes;");
  p("II – danos indiretos;");
  p("III – perda de oportunidade;");
  p("IV – perda de receita;");
  p("V – falhas operacionais decorrentes de terceiros;");
  p("VI – uso inadequado da plataforma;");
  p("VII – perda de dados causada pela CONTRATANTE;");
  p("VIII – indisponibilidades inevitáveis da infraestrutura tecnológica.");
  p(
    "10.3. Eventual indenização ficará limitada ao equivalente ao total efetivamente pago pela CONTRATANTE nos 12 (doze) meses anteriores ao evento danoso."
  );
  p(
    "10.4. A CONTRATANTE reconhece os riscos inerentes à atividade tecnológica, conectividade e dependência de infraestrutura digital."
  );

  h2("CLÁUSULA DÉCIMA PRIMEIRA – DA CONFIDENCIALIDADE");
  p(
    "11.1. As partes obrigam-se a manter absoluto sigilo acerca de informações técnicas, comerciais, estratégicas, financeiras, operacionais ou tecnológicas a que tiverem acesso em razão deste contrato."
  );
  p(
    "11.2. As informações confidenciais não poderão ser reproduzidas, divulgadas ou compartilhadas sem autorização expressa da parte titular."
  );
  p("11.3. A obrigação de confidencialidade permanecerá vigente por 5 (cinco) anos após o encerramento contratual.");
  p(
    "11.4. Encerrada a relação contratual, independentemente do motivo da rescisão, a CONTRATANTE poderá solicitar à CONTRATADA, no prazo de até 30 (trinta) dias contados do término contratual, a exportação e disponibilização dos dados armazenados na plataforma, em formato eletrônico estruturado, tecnicamente acessível e compatível com os recursos operacionais do sistema."
  );
  p(
    "11.5. A disponibilização dos dados ocorrerá mediante solicitação formal da CONTRATANTE e estará condicionada à inexistência de débitos vencidos relacionados ao presente contrato."
  );
  p(
    "11.6. A exportação compreenderá exclusivamente os dados inseridos, processados ou armazenados no âmbito da utilização regular da plataforma pela CONTRATANTE, não abrangendo código-fonte, estrutura interna do sistema, algoritmos, arquitetura tecnológica, documentação proprietária ou quaisquer ativos de propriedade intelectual da CONTRATADA."
  );
  p(
    "11.7. Decorrido o prazo sem solicitação expressa da CONTRATANTE, a CONTRATADA poderá promover a exclusão definitiva, anonimização ou descarte seguro das informações armazenadas, ressalvadas hipóteses legais ou regulatórias que imponham retenção obrigatória de determinados registros."
  );
  p(
    "11.8. Eventuais serviços extraordinários relacionados à migração assistida, adaptação técnica, tratamento específico de dados, conversão de formatos ou suporte operacional de transição poderão ser objeto de cobrança adicional mediante prévio alinhamento entre as partes."
  );

  h2("CLÁUSULA DÉCIMA SEGUNDA – DA PROTEÇÃO DE DADOS PESSOAIS (LGPD)");
  p(
    "12.1. As partes obrigam-se a observar integralmente a Lei nº 13.709/2018 (Lei Geral de Proteção de Dados Pessoais – LGPD), o Marco Civil da Internet e demais normas aplicáveis à proteção, privacidade e segurança da informação, comprometendo-se a adotar medidas técnicas, administrativas e organizacionais razoáveis, adequadas ao estado da técnica e compatíveis com a natureza dos dados tratados, visando prevenir acessos não autorizados, vazamentos, destruição, perda, alteração, comunicação, divulgação ou qualquer forma de tratamento inadequado, ilícito ou acidental de dados pessoais."
  );
  p(
    "12.2. Para os fins deste contrato, a CONTRATANTE será considerada controladora dos dados pessoais tratados por meio da plataforma, competindo-lhe exclusivamente definir as finalidades e bases legais do tratamento, garantir a legitimidade, adequação e regularidade das informações inseridas no sistema, obter consentimentos eventualmente necessários, atender solicitações de titulares de dados, cumprir obrigações regulatórias perante a Autoridade Nacional de Proteção de Dados – ANPD e demais autoridades competentes, bem como responsabilizar-se pela legalidade do tratamento realizado por seus colaboradores, usuários, representantes ou terceiros sob sua vinculação."
  );
  p(
    "12.3. A CONTRATADA atuará predominantemente na condição de operadora de dados pessoais, realizando o tratamento das informações estritamente nos limites necessários à execução dos serviços contratados e conforme instruções legítimas da CONTRATANTE, podendo, para fins de viabilização técnica da prestação dos serviços, utilizar suboperadores, provedores de hospedagem, infraestrutura em nuvem, serviços de processamento, APIs, plataformas integradas ou fornecedores terceiros relacionados à operação tecnológica da plataforma, permanecendo responsável pela adoção de medidas razoáveis de conformidade e segurança compatíveis com a natureza das atividades desempenhadas."
  );
  p(
    "12.4. A CONTRATADA compromete-se a manter diretrizes mínimas de segurança da informação compatíveis com padrões usuais de mercado, incluindo, quando aplicável e tecnicamente viável, mecanismos de controle de acesso, autenticação, rastreabilidade de operações, proteção de credenciais, monitoramento de ambiente, utilização de conexões seguras e políticas internas voltadas à proteção dos dados tratados."
  );
  p(
    "12.5. Na hipótese de incidente de segurança que possa acarretar risco ou dano relevante aos titulares de dados pessoais, a parte que tomar ciência do evento deverá comunicar a outra sem demora injustificada e, sempre que possível, no prazo de até 48 (quarenta e oito) horas contadas da ciência do incidente, fornecendo informações razoavelmente disponíveis acerca da natureza da ocorrência, categorias de dados afetados, possíveis impactos e medidas técnicas ou administrativas adotadas para contenção e mitigação dos efeitos."
  );
  p(
    "12.6. As partes comprometem-se a cooperar mutuamente em eventuais procedimentos administrativos, fiscalizações, requisições ou determinações emanadas da Autoridade Nacional de Proteção de Dados – ANPD ou de qualquer autoridade competente, observados os limites legais, contratuais, deveres de confidencialidade e proteção ao sigilo empresarial."
  );
  p("12.7. A CONTRATADA não será responsabilizada por irregularidades, ilicitudes ou inadequações decorrentes:");
  p("I – dos dados fornecidos, inseridos ou compartilhados pela CONTRATANTE;");
  p("II – da ausência de base legal válida para tratamento;");
  p("III – de falhas decorrentes de atos praticados pelos usuários da CONTRATANTE;");
  p("IV – de compartilhamentos indevidos promovidos pela própria CONTRATANTE;");
  p("V – de descumprimento de obrigações legais atribuídas à condição de controladora dos dados pessoais.");

  h2("CLÁUSULA DÉCIMA TERCEIRA – DA VALIDADE DAS PROVAS DIGITAIS");
  p("13.1. As partes reconhecem plena validade jurídica de:");
  p("I – assinaturas eletrônicas;");
  p("II – logs sistêmicos;");
  p("III – registros eletrônicos;");
  p("IV – e-mails;");
  p("V – mensagens eletrônicas;");
  p("VI – autenticações digitais;");
  p("VII – registros de acesso.");
  p(
    "13.2. Os registros eletrônicos poderão ser utilizados como meio de prova judicial ou extrajudicial, nos termos do art. 369 do CPC e legislação aplicável."
  );

  h2("CLÁUSULA DÉCIMA QUARTA – DO CASO FORTUITO E FORÇA MAIOR");
  p(
    "14.1. Nenhuma das partes será responsabilizada por falhas, atrasos ou interrupções decorrentes de caso fortuito ou força maior, incluindo ataques cibernéticos, falhas de telecomunicações, indisponibilidade de provedores, eventos climáticos, atos governamentais ou falhas sistêmicas externas."
  );

  h2("CLÁUSULA DÉCIMA QUINTA – DOS NÍVEIS DE SERVIÇO (SLA) E SUPORTE TÉCNICO");
  p(
    "15.1. A CONTRATADA disponibilizará suporte técnico relacionado à utilização da plataforma por meio dos canais oficiais de atendimento disponibilizados à CONTRATANTE, podendo incluir e-mail, sistema de chamados, plataforma digital, aplicativo de mensagens corporativas ou outros meios eletrônicos definidos operacionalmente entre as partes."
  );
  p(
    "15.2. O suporte técnico será prestado em dias úteis, de segunda-feira a sexta-feira, em horário comercial, compreendido entre 08h00 e 18h00, exceto feriados nacionais, estaduais ou municipais da sede da CONTRATADA, salvo disposição diversa formalmente ajustada entre as partes."
  );
  p(
    "15.3. Os chamados técnicos serão classificados conforme o grau de impacto operacional apresentado, observando-se os seguintes critérios mínimos de criticidade:"
  );
  p(
    "I – Criticidade Alta: incidentes que provoquem indisponibilidade total da plataforma, comprometimento integral das operações essenciais ou falha grave de segurança."
  );
  p(
    "II – Criticidade Média: incidentes que afetem funcionalidades relevantes da plataforma, sem impedir integralmente a continuidade das operações da CONTRATANTE."
  );
  p(
    "III – Criticidade Baixa: incidentes de baixo impacto operacional, dúvidas técnicas, solicitações de ajuste, melhorias, parametrizações ou questões não urgentes."
  );
  p(
    "15.4. Observados critérios razoáveis de complexidade técnica, disponibilidade operacional e eventual dependência de serviços terceiros, a CONTRATADA envidará esforços para atendimento dos chamados nos seguintes prazos estimados:"
  );
  p("• Criticidade Alta: resposta inicial em até 4 horas úteis; tratamento/resolução em até 24 horas úteis.");
  p("• Criticidade Média: resposta inicial em até 8 horas úteis; tratamento/resolução em até 3 dias úteis.");
  p("• Criticidade Baixa: resposta inicial em até 24 horas úteis; resolução conforme fila operacional e complexidade.");
  p(
    "15.5. Os prazos acima possuem natureza estimativa e referencial, não caracterizando obrigação de resultado ou garantia absoluta de resolução dentro do período indicado, especialmente quando houver:"
  );
  p("I – dependência de terceiros, APIs ou serviços externos;");
  p("II – falhas de infraestrutura alheias à CONTRATADA;");
  p("III – necessidade de desenvolvimento corretivo complexo;");
  p("IV – manutenção emergencial;");
  p("V – caso fortuito ou força maior.");
  p("15.6. Não serão considerados incidentes de responsabilidade da CONTRATADA:");
  p("I – falhas de internet ou infraestrutura da CONTRATANTE;");
  p("II – utilização inadequada da plataforma;");
  p("III – problemas decorrentes de equipamentos da CONTRATANTE;");
  p("IV – indisponibilidade de serviços terceiros;");
  p("V – atos praticados por usuários da CONTRATANTE;");
  p("VI – interrupções previamente comunicadas para manutenção programada.");
  p(
    "15.7. Solicitações de desenvolvimento de novas funcionalidades, customizações específicas, integrações extraordinárias ou alterações estruturais não se confundem com suporte técnico ordinário e poderão ser objeto de orçamento, prazo e contratação específica."
  );

  h2("CLÁUSULA DÉCIMA SEXTA – DO BACKUP E RECUPERAÇÃO DE DADOS");
  p(
    "16.1. A CONTRATADA realizará rotinas periódicas de backup dos dados armazenados na plataforma, observando critérios técnicos compatíveis com a natureza dos serviços prestados, podendo os procedimentos ocorrer diariamente, semanalmente ou em periodicidade definida conforme a infraestrutura tecnológica utilizada e as necessidades operacionais do sistema."
  );
  p(
    "16.2. Os backups serão mantidos conforme política interna de retenção de dados da CONTRATADA, observados critérios de segurança, capacidade de armazenamento, viabilidade técnica e tempo razoável de preservação das informações para fins de continuidade operacional e recuperação emergencial."
  );
  p(
    "16.3. A CONTRATANTE poderá solicitar a restauração de dados eventualmente disponíveis nos backups existentes, ficando a efetiva recuperação condicionada à integridade dos arquivos armazenados, à viabilidade técnica do procedimento e à existência válida dos registros correspondentes dentro da política de retenção aplicável."
  );
  p(
    "16.4. A CONTRATADA não garante recuperação integral, irrestrita ou permanente de informações em hipóteses de exclusão realizada pela própria CONTRATANTE, ação maliciosa de terceiros, corrupção massiva de dados, falhas externas de infraestrutura, indisponibilidade de serviços terceiros ou eventos caracterizados como caso fortuito ou força maior."
  );
  p(
    "16.5. Sem prejuízo das rotinas internas de backup da CONTRATADA, recomenda-se à CONTRATANTE manter mecanismos próprios e complementares de preservação das informações consideradas estratégicas, críticas ou indispensáveis às suas atividades operacionais."
  );

  h2("CLÁUSULA DÉCIMA SÉTIMA – DA GOVERNANÇA DA PRESTAÇÃO DOS SERVIÇOS");
  p(
    "17.1. As partes comprometem-se a manter comunicação operacional colaborativa e razoável durante a execução contratual, visando assegurar a adequada prestação dos serviços, o acompanhamento da evolução da plataforma e a resolução eficiente de demandas técnicas ou operacionais."
  );
  p(
    "17.2. Poderão ser realizados alinhamentos periódicos, reuniões técnicas, acompanhamentos operacionais, validações funcionais e tratativas relacionadas à evolução do sistema, priorização de demandas, melhorias, integrações e necessidades identificadas durante a execução contratual."
  );
  p(
    "17.3. A CONTRATANTE poderá encaminhar solicitações, incidentes, dúvidas técnicas, sugestões de melhoria ou demandas operacionais pelos canais oficiais de atendimento disponibilizados pela CONTRATADA, observados os fluxos internos de atendimento e priorização técnica."
  );
  p(
    "17.4. Demandas que impliquem alteração relevante de escopo, desenvolvimento de novas funcionalidades, customizações específicas, integrações extraordinárias, mudanças estruturais ou ampliação substancial dos serviços deverão ser previamente avaliadas pelas partes, podendo ensejar revisão de prazos, condições técnicas, cronograma e valores contratados."
  );
  p(
    "17.5. As partes poderão definir pontos focais ou responsáveis operacionais para centralização das comunicações, acompanhamento de demandas e eventual escalonamento de questões técnicas, administrativas ou estratégicas relacionadas à execução contratual."
  );
  p(
    "17.6. As comunicações operacionais realizadas por e-mail, plataformas digitais, sistemas de chamados, aplicativos corporativos ou demais meios eletrônicos utilizados pelas partes serão consideradas válidas para fins de acompanhamento, registro e gestão da prestação dos serviços."
  );

  h2("CLÁUSULA DÉCIMA OITAVA – DAS DISPOSIÇÕES GERAIS");
  p(
    "18.1. A eventual tolerância quanto ao descumprimento contratual não implicará novação, renúncia ou alteração tácita das obrigações pactuadas."
  );
  p("18.2. A nulidade parcial de cláusula contratual não prejudicará a validade das demais disposições.");
  p(
    "18.3. A CONTRATADA poderá promover atualizações, melhorias, correções, adaptações técnicas e alterações evolutivas na plataforma, em razão da natureza dinâmica dos serviços tecnológicos objeto deste contrato, comprometendo-se, contudo, a não realizar supressão substancial de funcionalidades essenciais contratadas sem prévia comunicação à CONTRATANTE, acompanhada de justificativa técnica, operacional, regulatória ou de segurança da informação, ressalvadas hipóteses emergenciais, exigências legais, vulnerabilidades críticas ou inviabilidade técnica superveniente."
  );
  p("18.4. O presente instrumento constitui título executivo extrajudicial, nos termos do art. 784, III, do Código de Processo Civil.");

  h2("CLÁUSULA DÉCIMA NONA – DO FORO");
  p(
    `19.1. Fica eleito o foro da Comarca de ${d.foro}, com renúncia expressa a qualquer outro, por mais privilegiado que seja, para dirimir controvérsias oriundas deste contrato.`
  );

  p("E, por estarem justas e contratadas, firmam o presente instrumento em duas vias de igual teor e forma.");
  p(`${d.cidade}, ${d.dataTexto}.`);

  return B;
}

export function buildSaasContractText(d: SaasContractData): string {
  return buildSaasContractBlocks(d)
    .map((b) => b.text)
    .join("\n\n");
}

export function generateSaasContractPdf(d: SaasContractData) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const marginX = 20;
  const marginTop = 20;
  const marginBottom = 20;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - marginX * 2;
  let y = marginTop;

  const ensure = (h: number) => {
    if (y + h > pageH - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const blocks = buildSaasContractBlocks(d);

  blocks.forEach((b) => {
    if (b.type === "h1") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      const lines = doc.splitTextToSize(b.text, maxW) as string[];
      ensure(lines.length * 5.5 + 6);
      lines.forEach((ln) => {
        doc.text(ln, pageW / 2, y, { align: "center" });
        y += 5.5;
      });
      y += 6;
    } else if (b.type === "h2") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(b.text, maxW) as string[];
      ensure(lines.length * 5 + 6);
      y += 3;
      lines.forEach((ln) => {
        doc.text(ln, marginX, y);
        y += 5;
      });
      y += 2;
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      const lines = doc.splitTextToSize(b.text, maxW) as string[];
      lines.forEach((ln) => {
        ensure(5);
        doc.text(ln, marginX, y, { maxWidth: maxW });
        y += 5;
      });
      y += 3;
    }
  });

  // Assinaturas
  const sigBlock = (title: string, sub: string[]) => {
    ensure(28);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("________________________________________", marginX, y);
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.text(title, marginX, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    sub.forEach((s) => {
      doc.text(s, marginX, y);
      y += 5;
    });
    y += 6;
  };

  y += 8;
  sigBlock(d.contratanteRazao, ["CONTRATANTE", `CNPJ: ${d.contratanteCnpj}`]);
  sigBlock(d.contratadaRazao, ["CONTRATADA", `CNPJ: ${d.contratadaCnpj}`]);
  sigBlock("TESTEMUNHA 1", ["Nome: ______________________________", "CPF: _______________________________"]);
  sigBlock("TESTEMUNHA 2", ["Nome: ______________________________", "CPF: _______________________________"]);

  // Paginação
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Página ${i} de ${total}`, pageW - marginX, pageH - 10, { align: "right" });
  }

  const safe = d.contratanteRazao.replace(/[^\w]+/g, "-").toLowerCase();
  doc.save(`contrato-saas-${safe}.pdf`);
}

// ===================== PROPOSTA (modelo do contrato SaaS) =====================

export interface SaasProposalMeta {
  numero: string;
  emissaoISO: string;
  validadeDias: string;
  periodicidade: string;
  condicoes: string;
  observacoes: string;
  items: { descricao: string; detalhe: string; quantidade: number; valor: number }[];
  subtotal: number;
  desconto: number;
  total: number;
}

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number.isFinite(v) ? v : 0);

export function generateSaasProposalPdf(d: SaasContractData, m: SaasProposalMeta) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const marginX = 20;
  const marginTop = 20;
  const marginBottom = 20;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - marginX * 2;
  let y = marginTop;

  const ensure = (h: number) => {
    if (y + h > pageH - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const para = (text: string, bold = false, size = 10, align: "left" | "center" = "left") => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, maxW) as string[];
    lines.forEach((ln) => {
      ensure(5.5);
      if (align === "center") doc.text(ln, pageW / 2, y, { align: "center" });
      else doc.text(ln, marginX, y, { maxWidth: maxW });
      y += size >= 11 ? 5.5 : 5;
    });
    y += 3;
  };

  // Cabeçalho da proposta
  doc.setFillColor(30, 58, 95);
  doc.rect(0, 0, pageW, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("PROPOSTA DE PRESTAÇÃO DE SERVIÇOS (SaaS)", marginX, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Nº ${m.numero}`, pageW - marginX, 13, { align: "right" });
  const dataEmissao = new Date(`${m.emissaoISO}T12:00:00`).toLocaleDateString("pt-BR");
  doc.text(dataEmissao, pageW - marginX, 20, { align: "right" });
  doc.text(`Software: ${d.softwareNome}`, marginX, 20);
  doc.setTextColor(0, 0, 0);
  y = 36;

  para(
    `A ${d.contratadaRazao}, inscrita no CNPJ sob o nº ${d.contratadaCnpj}, apresenta à ${d.contratanteRazao}, inscrita no CNPJ sob o nº ${d.contratanteCnpj}, a presente proposta comercial para licenciamento de uso, implantação, manutenção, suporte e evolução do software “${d.softwareNome}”, em modelo SaaS, nas condições abaixo e conforme os termos contratuais que integram este documento.`
  );

  // Investimento
  para("INVESTIMENTO", true, 11);
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [["Descrição", "Detalhe", "Qtd", "Valor unit.", "Total"]],
    body: m.items.map((i) => [
      i.descricao,
      i.detalhe,
      String(i.quantidade),
      brl(i.valor),
      brl((i.quantidade || 0) * (i.valor || 0)),
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [30, 58, 95] },
    columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Subtotal: ${brl(m.subtotal)}`, pageW - marginX, y, { align: "right" });
  if (m.desconto > 0) {
    y += 5;
    doc.text(`Desconto: -${brl(m.desconto)}`, pageW - marginX, y, { align: "right" });
  }
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`TOTAL ${m.periodicidade.toUpperCase()}: ${brl(m.total)}`, pageW - marginX, y, { align: "right" });
  y += 10;

  para("CONDIÇÕES COMERCIAIS", true, 11);
  para(
    `${m.condicoes}\nValidade da proposta: ${m.validadeDias} dias a partir da emissão.${m.observacoes ? `\n${m.observacoes}` : ""}`
  );

  // Minuta contratual
  doc.addPage();
  y = marginTop;
  para("MINUTA CONTRATUAL – TERMOS E CONDIÇÕES", true, 11, "center");

  buildSaasContractBlocks(d).forEach((b) => {
    if (b.type === "h1") para(b.text, true, 11, "center");
    else if (b.type === "h2") {
      y += 2;
      para(b.text, true, 10);
    } else para(b.text);
  });

  // Assinaturas
  const sigBlock = (title: string, sub: string[]) => {
    ensure(28);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("________________________________________", marginX, y);
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.text(title, marginX, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    sub.forEach((s) => {
      doc.text(s, marginX, y);
      y += 5;
    });
    y += 6;
  };

  y += 8;
  para(`${d.cidade}, ${d.dataTexto}.`);
  sigBlock(d.contratanteRazao, ["CONTRATANTE", `CNPJ: ${d.contratanteCnpj}`]);
  sigBlock(d.contratadaRazao, ["CONTRATADA", `CNPJ: ${d.contratadaCnpj}`]);

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Página ${i} de ${total}`, pageW - marginX, pageH - 10, { align: "right" });
  }

  doc.save(`proposta-${m.numero}.pdf`);
}
