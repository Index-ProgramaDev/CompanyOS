import { db, initSchema } from './db.js';
import { hashPassword, DEFAULT_PERMISSIONS } from './auth.js';

function daysAgo(n, hour = 10, min = 0) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, min, 0, 0);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function seedDatabase({ force = false } = {}) {
  initSchema();

  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existing.count > 0 && !force) {
    return false;
  }

  if (force) {
    db.exec(`
      DELETE FROM project_files;
      DELETE FROM project_comments;
      DELETE FROM project_tasks;
      DELETE FROM projects;
      DELETE FROM contracts;
      DELETE FROM clients;
      DELETE FROM lead_interactions;
      DELETE FROM leads;
      DELETE FROM activity_logs;
      DELETE FROM sessions;
      DELETE FROM users;
    `);
  }

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, sector, role_title, permissions_json, status, weekly_capacity_hours, avatar_color)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const adminId = Number(insertUser.run(
    'Administrador Principal',
    'admin@companyos.com',
    hashPassword('admin123'),
    'admin',
    'Diretor de Operações',
    JSON.stringify(DEFAULT_PERMISSIONS.admin),
    'active',
    40,
    '#4F46E5'
  ).lastInsertRowid);

  const mkt1Id = Number(insertUser.run(
    'Marina Alves',
    'marina@companyos.com',
    hashPassword('mkt123'),
    'marketing',
    'Executiva de Prospecção',
    JSON.stringify(DEFAULT_PERMISSIONS.marketing),
    'active',
    40,
    '#0EA5E9'
  ).lastInsertRowid);

  const mkt2Id = Number(insertUser.run(
    'Lucas Ferreira',
    'lucas@companyos.com',
    hashPassword('mkt123'),
    'marketing',
    'SDR / Marketing',
    JSON.stringify(DEFAULT_PERMISSIONS.marketing),
    'active',
    40,
    '#10B981'
  ).lastInsertRowid);

  const dev1Id = Number(insertUser.run(
    'Rafael Costa',
    'rafael@companyos.com',
    hashPassword('dev123'),
    'production',
    'Desenvolvedor Full-Stack',
    JSON.stringify(DEFAULT_PERMISSIONS.production),
    'active',
    38,
    '#8B5CF6'
  ).lastInsertRowid);

  const dev2Id = Number(insertUser.run(
    'Camila Rocha',
    'camila@companyos.com',
    hashPassword('dev123'),
    'production',
    'UI/UX & Front-End',
    JSON.stringify(DEFAULT_PERMISSIONS.production),
    'active',
    36,
    '#F59E0B'
  ).lastInsertRowid);

  const dev3Id = Number(insertUser.run(
    'Diego Mendes',
    'diego@companyos.com',
    hashPassword('dev123'),
    'production',
    'Engenheiro Web Senior',
    JSON.stringify(DEFAULT_PERMISSIONS.production),
    'active',
    40,
    '#EC4899'
  ).lastInsertRowid);

  // Leads variados cobrindo todo o pipeline
  const insertLead = db.prepare(`
    INSERT INTO leads (
      company_name, contact_name, phone, email, current_website, service_type,
      interest_level, stage, origin, owner_id, delegated_to_id, delegated_by_id,
      delegated_at, delegation_note, meeting_date, next_action, notes, estimated_value,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const leadsData = [
    ['Clínica Vida Nova', 'Dra. Fernanda Lima', '(11) 98822-1100', 'fernanda@vidanova.med.br', 'https://vidanova.med.br', 'Site Institucional + Agendamento', 'muito_alto', 'encaminhado', 'manual', mkt1Id, adminId, mkt1Id, daysAgo(1, 14, 20), 'Cliente pronta para fechar, pediu proposta detalhada para novo site com agenda online.', dateOffset(2) + ' 15:00', 'Enviar proposta comercial final', 'Faturamento alto, decisão rápida com sócio.', 12500, daysAgo(6), daysAgo(1)],
    ['Studio Arquitetura Forma', 'Eduardo Martins', '(11) 97744-5521', 'eduardo@formaarq.com.br', 'https://formaarq.com.br', 'Portfolio Interativo', 'alto', 'encaminhado', 'import', mkt2Id, adminId, mkt2Id, daysAgo(2, 11, 0), 'Adorou nosso portfólio. Quer agendar fechamento com o Admin.', dateOffset(1) + ' 10:30', 'Alinhar cronograma e contrato', 'Precisa lançar antes da feira de arquitetura.', 8900, daysAgo(9), daysAgo(2)],
    ['Logística Express BR', 'Roberto Nascimento', '(21) 99123-4488', 'roberto@expressbr.log.br', 'https://expressbr.log.br', 'Sistema Web Interno', 'muito_alto', 'fechado', 'manual', mkt1Id, adminId, mkt1Id, daysAgo(12, 16, 0), 'Contrato corporativo de sistema de rastreio e painel.', daysAgo(10), 'Projeto enviado para produção', 'Fechado em 3 parcelas.', 28000, daysAgo(18), daysAgo(8)],
    ['Sabor & Arte Bistrô', 'Juliana Prado', '(11) 96655-3322', 'juliana@saborarte.com.br', 'https://saborarte.com.br', 'Landing Page + Cardápio Digital', 'alto', 'fechado', 'manual', mkt2Id, adminId, mkt2Id, daysAgo(10, 9, 45), 'Cliente fechou pacote completo de lançamento.', daysAgo(9), 'Acompanhar entrega com produção', 'Prioridade média.', 6200, daysAgo(15), daysAgo(7)],
    ['Construtora Horizonte', 'Paulo Henrique', '(31) 99811-2233', 'paulo@horizontecorp.com.br', 'https://horizontecorp.com.br', 'Site Institucional + SEO', 'muito_alto', 'fechado', 'import', mkt1Id, adminId, mkt1Id, daysAgo(8, 13, 15), 'Empresa de médio porte querendo renovar presença digital.', daysAgo(7), 'Revisar escopo técnico', 'Contrato assinado.', 15800, daysAgo(14), daysAgo(5)],
    ['AutoPeças Central', 'Marcelo Dias', '(11) 95511-8899', 'marcelo@autopecascentral.com', '', 'Catálogo Online B2B', 'alto', 'reuniao_agendada', 'import', mkt1Id, null, null, null, '', dateOffset(3) + ' 14:00', 'Realizar reunião de diagnóstico', 'Quer sair das planilhas de pedidos.', 9500, daysAgo(5), daysAgo(1)],
    ['PetCare Vet', 'Camila Barros', '(41) 99200-3344', 'contato@petcarevet.com.br', 'https://petcarevet.com.br', 'Site + WhatsApp Integrado', 'alto', 'reuniao_agendada', 'manual', mkt2Id, null, null, null, '', dateOffset(2) + ' 11:00', 'Apresentar cases do setor pet', 'Interessada em entrega rápida.', 5800, daysAgo(4), daysAgo(1)],
    ['Academia Pulso Fit', 'Thiago Souza', '(11) 94433-1122', 'thiago@pulsofit.com.br', 'https://pulsofit.com.br', 'Landing Page de Conversão', 'medio', 'interessado', 'import', mkt1Id, null, null, null, '', null, 'Enviar estimativa de investimento', 'Quer campanha para verão.', 4500, daysAgo(4), daysAgo(2)],
    ['Contabilidade Exata', 'Patricia Gomes', '(19) 98765-4321', 'patricia@exatacont.com.br', 'https://exatacont.com.br', 'Site Institucional', 'medio', 'interessado', 'manual', mkt2Id, null, null, null, '', null, 'Fazer follow-up por WhatsApp', 'Pediu para retomar após fechamento mensal.', 6800, daysAgo(3), daysAgo(1)],
    ['Ótica Visão Clara', 'André Ribeiro', '(11) 93322-7766', 'andre@visaoclara.com.br', '', 'E-commerce', 'alto', 'em_abordagem', 'import', mkt1Id, null, null, null, '', null, 'Segunda tentativa de ligação', 'Tem 3 lojas físicas.', 18500, daysAgo(2), daysAgo(1)],
    ['Escola Futuro Criativo', 'Beatriz Monteiro', '(21) 98877-6655', 'beatriz@futurocriativo.edu.br', 'https://futurocriativo.edu.br', 'Portal do Aluno', 'medio', 'em_abordagem', 'import', mkt2Id, null, null, null, '', null, 'Enviar email de apresentação', 'Buscando modernização para o próximo semestre.', 22000, daysAgo(2), daysAgo(1)],
    ['Móveis Madeira Nobre', 'Carlos Eduardo', '(48) 99112-3344', 'carlos@madeiranobre.com.br', '', 'Catálogo + Site', 'baixo', 'novo', 'import', mkt1Id, null, null, null, '', null, 'Fazer primeiro contato', 'Lead da planilha de feiras.', 7400, daysAgo(1), daysAgo(1)],
    ['SolarTech Energia', 'Renata Oliveira', '(62) 98123-9876', 'renata@solartech.eco.br', 'https://solartech.eco.br', 'Landing Page + Calculadora', 'alto', 'novo', 'import', mkt2Id, null, null, null, '', null, 'Qualificar interesse por telefone', 'Empresa em expansão no Centro-Oeste.', 11200, daysAgo(1), daysAgo(1)],
    ['Advocacia Silva & Ramos', 'Dr. Gustavo Ramos', '(11) 97123-4567', 'gustavo@silvaramos.adv.br', 'https://silvaramos.adv.br', 'Site Institucional', 'medio', 'novo', 'manual', mkt1Id, null, null, null, '', null, 'Validar decisor', 'Indicação orgânica.', 8200, daysAgo(0, 9, 15), daysAgo(0, 9, 15)],
  ];

  const leadIds = [];
  for (const l of leadsData) {
    leadIds.push(Number(insertLead.run(...l).lastInsertRowid));
  }

  // Interações de histórico nos leads
  const insertInteraction = db.prepare(`
    INSERT INTO lead_interactions (lead_id, user_id, type, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertInteraction.run(leadIds[0], mkt1Id, 'ligacao', 'Primeiro contato realizado. Dra. Fernanda informou que o site atual é lento e não possui agendamento.', daysAgo(5, 10, 30));
  insertInteraction.run(leadIds[0], mkt1Id, 'whatsapp', 'Enviado portfólio de clínicas atendidas. Feedback muito positivo.', daysAgo(3, 15, 0));
  insertInteraction.run(leadIds[0], mkt1Id, 'encaminhamento', 'Cliente encaminhada ao Admin para proposta final e fechamento.', daysAgo(1, 14, 20));
  insertInteraction.run(leadIds[1], mkt2Id, 'email', 'Apresentação comercial enviada com cases de arquitetura.', daysAgo(6, 11, 10));
  insertInteraction.run(leadIds[1], mkt2Id, 'encaminhamento', 'Encaminhado ao Admin para reunião de contrato.', daysAgo(2, 11, 0));
  insertInteraction.run(leadIds[2], mkt1Id, 'reuniao', 'Reunião de escopo concluída com diretor de operações.', daysAgo(13, 14, 0));
  insertInteraction.run(leadIds[2], adminId, 'contrato', 'Contrato assinado no valor de R$ 28.000,00.', daysAgo(8, 17, 0));
  insertInteraction.run(leadIds[3], adminId, 'contrato', 'Contrato assinado no valor de R$ 6.200,00.', daysAgo(7, 16, 10));
  insertInteraction.run(leadIds[4], adminId, 'contrato', 'Contrato assinado no valor de R$ 15.800,00.', daysAgo(5, 11, 45));

  // Clientes vinculados aos leads encaminhados e fechados
  const insertClient = db.prepare(`
    INSERT INTO clients (lead_id, company_name, contact_name, phone, email, current_website, referred_by_id, negotiated_by_id, closed_by_id, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const client1 = Number(insertClient.run(leadIds[0], 'Clínica Vida Nova', 'Dra. Fernanda Lima', '(11) 98822-1100', 'fernanda@vidanova.med.br', 'https://vidanova.med.br', mkt1Id, adminId, null, 'em_negociacao', daysAgo(1), daysAgo(1)).lastInsertRowid);
  const client2 = Number(insertClient.run(leadIds[1], 'Studio Arquitetura Forma', 'Eduardo Martins', '(11) 97744-5521', 'eduardo@formaarq.com.br', 'https://formaarq.com.br', mkt2Id, adminId, null, 'em_negociacao', daysAgo(2), daysAgo(2)).lastInsertRowid);
  const client3 = Number(insertClient.run(leadIds[2], 'Logística Express BR', 'Roberto Nascimento', '(21) 99123-4488', 'roberto@expressbr.log.br', 'https://expressbr.log.br', mkt1Id, adminId, adminId, 'ativo', daysAgo(12), daysAgo(8)).lastInsertRowid);
  const client4 = Number(insertClient.run(leadIds[3], 'Sabor & Arte Bistrô', 'Juliana Prado', '(11) 96655-3322', 'juliana@saborarte.com.br', 'https://saborarte.com.br', mkt2Id, adminId, adminId, 'ativo', daysAgo(10), daysAgo(7)).lastInsertRowid);
  const client5 = Number(insertClient.run(leadIds[4], 'Construtora Horizonte', 'Paulo Henrique', '(31) 99811-2233', 'paulo@horizontecorp.com.br', 'https://horizontecorp.com.br', mkt1Id, adminId, adminId, 'ativo', daysAgo(8), daysAgo(5)).lastInsertRowid);

  // Contratos e propostas
  const insertContract = db.prepare(`
    INSERT INTO contracts (client_id, lead_id, title, value, status, owner_id, closed_by_id, closed_at, notes, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertContract.run(client1, leadIds[0], 'Proposta Site Institucional + Agendamento', 12500, 'enviado', adminId, null, null, 'Aguardando retorno da diretoria.', daysAgo(1), daysAgo(1));
  insertContract.run(client2, leadIds[1], 'Proposta Portfólio Interativo', 8900, 'proposta', adminId, null, null, 'Em revisão de escopo.', daysAgo(2), daysAgo(2));
  const c3 = Number(insertContract.run(client3, leadIds[2], 'Sistema Web de Rastreamento Logístico', 28000, 'fechado', adminId, adminId, daysAgo(8), 'Assinado com prazo de 45 dias.', daysAgo(10), daysAgo(8)).lastInsertRowid);
  const c4 = Number(insertContract.run(client4, leadIds[3], 'Landing Page + Cardápio Digital', 6200, 'fechado', adminId, adminId, daysAgo(7), 'Pagamento 50/50.', daysAgo(8), daysAgo(7)).lastInsertRowid);
  const c5 = Number(insertContract.run(client5, leadIds[4], 'Site Institucional + SEO Técnico', 15800, 'fechado', adminId, adminId, daysAgo(5), 'Inclui painel de empreendimentos.', daysAgo(6), daysAgo(5)).lastInsertRowid);

  // Projetos distribuídos na produção (mostrando variação de carga real por horas)
  const insertProject = db.prepare(`
    INSERT INTO projects (
      client_id, contract_id, client_name, client_contact, name, briefing, scope,
      responsible_id, start_date, due_date, priority, status, estimated_hours,
      complexity, progress, completed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p1 = Number(insertProject.run(
    client3, c3, 'Logística Express BR', 'Roberto Nascimento · (21) 99123-4488',
    'Sistema de Rastreamento Web', 'Permitir rastreio de cargas em tempo real e painel de operadores.',
    'API REST, autenticação, dashboard operacional, exportação PDF e alertas.',
    dev3Id, dateOffset(-10), dateOffset(12), 'alta', 'desenvolvimento', 28, 'alta', 62, null, daysAgo(8), daysAgo(0)
  ).lastInsertRowid);

  const p2 = Number(insertProject.run(
    client4, c4, 'Sabor & Arte Bistrô', 'Juliana Prado · (11) 96655-3322',
    'Landing Page + Cardápio Digital', 'Site responsivo com cardápio por categoria e botão de reservas.',
    'Design UI/UX, front-end mobile-first, integração WhatsApp e deploy.',
    dev2Id, dateOffset(-8), dateOffset(3), 'media', 'revisao', 12, 'simples', 85, null, daysAgo(7), daysAgo(0)
  ).lastInsertRowid);

  const p3 = Number(insertProject.run(
    client5, c5, 'Construtora Horizonte', 'Paulo Henrique · (31) 99811-2233',
    'Site Institucional + Empreendimentos', 'Renovar marca digital e destacar obras em andamento e lançamentos.',
    'Home, página de empreendimentos com filtros, formulário de leads e SEO.',
    dev1Id, dateOffset(-6), dateOffset(8), 'alta', 'desenvolvimento', 22, 'media', 45, null, daysAgo(5), daysAgo(0)
  ).lastInsertRowid);

  const p4 = Number(insertProject.run(
    null, null, 'Rede Dental Prime', 'Dr. Marcos · (11) 97000-1212',
    'Otimização de Performance & SEO', 'Melhorar Core Web Vitals e indexação local das 4 unidades.',
    'Auditoria Lighthouse, compressão de imagens, schema markup e ajustes CSS/JS.',
    dev1Id, dateOffset(-4), dateOffset(-1), 'alta', 'fila', 10, 'media', 15, null, daysAgo(4), daysAgo(1)
  ).lastInsertRowid);

  const p5 = Number(insertProject.run(
    null, null, 'TechCursos EAD', 'Livia Santos · (11) 98000-3434',
    'Redesign de Checkout', 'Aumentar conversão no pagamento de assinaturas mensais.',
    'Novo fluxo de 2 etapas, validação inline e testes de responsividade.',
    dev3Id, dateOffset(-5), dateOffset(6), 'media', 'revisao', 10, 'media', 90, null, daysAgo(5), daysAgo(0)
  ).lastInsertRowid);

  const p6 = Number(insertProject.run(
    null, null, 'Café da Serra', 'Helena Melo · (35) 99100-5656',
    'Landing Page Assinatura', 'Página de apresentação para clube de café especial.',
    'Hero animado, seção de planos, FAQ e formulário de interesse.',
    dev2Id, dateOffset(-20), dateOffset(-6), 'baixa', 'concluido', 8, 'simples', 100, daysAgo(6), daysAgo(20), daysAgo(6)
  ).lastInsertRowid);

  // Etapas / tarefas de projeto
  const insertTask = db.prepare(`
    INSERT INTO project_tasks (project_id, title, is_completed, assigned_to_id, due_date, completed_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertTask.run(p1, 'Modelagem de banco e arquitetura da API', 1, dev3Id, dateOffset(-6), daysAgo(6));
  insertTask.run(p1, 'Painel de rastreio em tempo real', 1, dev3Id, dateOffset(-1), daysAgo(1));
  insertTask.run(p1, 'Exportação de relatórios PDF', 0, dev3Id, dateOffset(6), null);
  insertTask.run(p1, 'Testes de homologação e deploy', 0, dev3Id, dateOffset(11), null);

  insertTask.run(p2, 'Layout Figma aprovado pelo cliente', 1, dev2Id, dateOffset(-5), daysAgo(5));
  insertTask.run(p2, 'Desenvolvimento do cardápio digital', 1, dev2Id, dateOffset(-2), daysAgo(2));
  insertTask.run(p2, 'Revisão final de textos e imagens', 0, dev2Id, dateOffset(2), null);

  insertTask.run(p3, 'Estruturação das páginas principais', 1, dev1Id, dateOffset(-2), daysAgo(2));
  insertTask.run(p3, 'Filtros dinâmicos de empreendimentos', 0, dev1Id, dateOffset(4), null);
  insertTask.run(p3, 'Configuração de SEO técnico e analytics', 0, dev1Id, dateOffset(7), null);

  insertTask.run(p4, 'Auditoria inicial de performance', 0, dev1Id, dateOffset(-1), null);
  insertTask.run(p5, 'Ajustes finais de responsividade mobile', 1, dev3Id, dateOffset(1), daysAgo(1));
  insertTask.run(p6, 'Publicação em produção e entrega', 1, dev2Id, dateOffset(-6), daysAgo(6));

  // Comentários nos projetos
  const insertComment = db.prepare(`
    INSERT INTO project_comments (project_id, user_id, content, created_at)
    VALUES (?, ?, ?, ?)
  `);
  insertComment.run(p1, dev3Id, 'Módulo de rastreio finalizado. Iniciando integração de alertas por e-mail.', daysAgo(1, 16, 40));
  insertComment.run(p1, adminId, 'Excelente progresso, Diego! Priorize o relatório PDF na sequência.', daysAgo(0, 9, 30));
  insertComment.run(p2, dev2Id, 'Cardápio mobile validado. Enviado link de homologação para revisão.', daysAgo(0, 11, 10));
  insertComment.run(p3, dev1Id, 'Aguardando fotos em alta resolução da fachada do novo empreendimento.', daysAgo(1, 14, 25));

  // Sessões / monitoramento realista (hoje + últimos 6 dias)
  const insertSession = db.prepare(`
    INSERT INTO sessions (user_id, token_id, login_at, logout_at, last_activity_at, last_heartbeat_at, active_seconds, idle_seconds, total_seconds, status, work_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const today = dateOffset(0);
  const memberProfiles = [
    { id: mkt1Id, status: 'online', active: 13800, idle: 1500, total: 15300, loginHour: 9 },
    { id: mkt2Id, status: 'idle', active: 7200, idle: 1800, total: 9000, loginHour: 9 },
    { id: dev1Id, status: 'online', active: 18400, idle: 1200, total: 19600, loginHour: 8 },
    { id: dev2Id, status: 'online', active: 16200, idle: 900, total: 17100, loginHour: 9 },
    { id: dev3Id, status: 'offline', active: 11400, idle: 1100, total: 12500, loginHour: 8 },
  ];

  memberProfiles.forEach((m, idx) => {
    const loginAt = `${today} 0${m.loginHour}:05:00`;
    const logoutAt = m.status === 'offline' ? `${today} 12:35:00` : null;
    insertSession.run(
      m.id,
      `seed-today-${m.id}-${idx}`,
      loginAt,
      logoutAt,
      daysAgo(0, Math.min(18, m.loginHour + 4), 10 + idx * 7),
      daysAgo(0, Math.min(18, m.loginHour + 4), 10 + idx * 7),
      m.active,
      m.idle,
      m.total,
      m.status,
      today
    );

    // Histórico semanal (últimos 6 dias)
    for (let d = 1; d <= 6; d++) {
      const workDate = dateOffset(-d);
      const baseActive = 14000 + ((d * 1700 + m.id * 900) % 10800);
      const baseIdle = 1200 + ((d * 400 + m.id * 250) % 1800);
      insertSession.run(
        m.id,
        `seed-${workDate}-${m.id}`,
        `${workDate} 09:00:00`,
        `${workDate} 17:30:00`,
        `${workDate} 17:28:00`,
        `${workDate} 17:28:00`,
        baseActive,
        baseIdle,
        baseActive + baseIdle,
        'offline',
        workDate
      );
    }
  });

  // Logs de atividade recentes
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (user_id, action, entity_type, entity_id, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertLog.run(mkt1Id, 'lead_delegated', 'lead', leadIds[0], 'Encaminhou o lead Clínica Vida Nova ao administrador.', daysAgo(1, 14, 20));
  insertLog.run(mkt2Id, 'lead_delegated', 'lead', leadIds[1], 'Encaminhou o lead Studio Arquitetura Forma ao administrador.', daysAgo(2, 11, 0));
  insertLog.run(adminId, 'contract_closed', 'contract', c3, 'Fechou contrato de R$ 28.000,00 com Logística Express BR.', daysAgo(8, 17, 0));
  insertLog.run(dev3Id, 'project_updated', 'project', p1, 'Atualizou progresso de Sistema de Rastreamento Web para 62%.', daysAgo(0, 10, 15));
  insertLog.run(dev2Id, 'project_stage', 'project', p2, 'Moveu Landing Page + Cardápio Digital para Em revisão.', daysAgo(0, 11, 12));
  insertLog.run(dev1Id, 'project_comment', 'project', p3, 'Adicionou comentário em Site Institucional + Empreendimentos.', daysAgo(1, 14, 25));

  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const seeded = seedDatabase({ force });
  console.log(seeded ? 'Seed executado com sucesso!' : 'Banco já possui usuários. Use --force para recriar.');
}
