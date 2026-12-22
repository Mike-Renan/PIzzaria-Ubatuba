// ==========================================
// 1. TABELA DE TAXAS DE ENTREGA (UBATUBA)
// ==========================================
const tabelaTaxasEntrega = {
    "ipiranguinha": 5, "vale do sol": 5, "parque dos ministerios": 6, "morro das mocas": 7,
    "cachoeira dos macacos": 10, "figueira": 10, "colonia": 15, "emdurb": 10, "sitieto": 15,
    "cdhu": 6, "marafunda": 7, "bela vista": 7, "mato dentro": 8, "jd carolina": 7,
    "monte valerio": 13, "ressaca": 10, "centro": 10, "silop": 10, "umuarama": 10,
    "sumare": 10, "anchieta": 10, "estufa 1": 10, "estufa 2": 10, "itagua": 10,
    "pq vivamar": 10, "praia grande": 15, "tenorio": 15, "acarau": 10, "pedreira alta": 10,
    "pedreira baixa": 10, "pereque acu": 10, "taquaral": 13, "angelin": 13, "usina velha": 10, "sesmaria": 15, "seis maria": 15, "sumidouro": 10
};

const WHATSAPP_PIZZARIA = '5512996353271';
const CHAVE_PIX_PADRAO = '12996353271';

function normalizarTexto(texto) {
    return texto ? texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : "";
}

function formatarNomeBairro(chave) {
    const especiais = {
        "cdhu": "CDHU",
        "emdurb": "EMDURB",
        "jd carolina": "Jd. Carolina",
        "pq vivamar": "Pq. Vivamar",
        "silop": "SILOP"
    };
    if (especiais[chave]) return especiais[chave];
    return chave.replace(/\b\w/g, l => l.toUpperCase());
}

function montarLinkComprovanteZap(numeroComanda, nomeCliente, valor, titularPix) {
    const titularLinha = titularPix ? `\n*Titular do Pix:* ${titularPix}` : '';
    const msg =
        `Olá! Segue o comprovante do *Pedido #${numeroComanda}* (Pizzaria Baratela).\n` +
        `*Cliente:* ${nomeCliente}${titularLinha}\n` +
        `*Valor:* R$ ${Number(valor || 0).toFixed(2).replace('.', ',')}`;
    return `https://wa.me/${WHATSAPP_PIZZARIA}?text=${encodeURIComponent(msg)}`;
}

// Catálogo dinâmico alimentado pelo Supabase
let catalogoSabores = [];

const SUPABASE_URL = 'https://yaxzlfxyiifyuiytkoyw.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_SzTAcXjJTK5bkIOfAA_2cw_X6_2w7JC'; 
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function carregarCardapioDoBanco() {
    const { data, error } = await supabaseClient
        .from('cardapio')
        .select('*')
        .eq('ativo', true)
        .order('nome', { ascending: true });

    if (!error && data) {
        catalogoSabores = data;
        gerarCamposDeSabores();
    }
}

function verificarPix() {
    const metodo = document.getElementById('paymentMethod')?.value;
    const areaPix = document.getElementById('areaPix');
    if (areaPix) areaPix.style.display = (metodo === 'Pix' || (metodo && metodo.toLowerCase().includes('pix'))) ? 'block' : 'none';
}

window.alternarTipoPedido = function() {
    const tipoEl = document.querySelector('input[name="tipo_pedido"]:checked');
    const tipo = tipoEl ? tipoEl.value : 'entrega';
    const secaoEndereco = document.getElementById('secao-endereco');
    const inputEndereco = document.getElementById('clientAddress');
    const inputBairro = document.getElementById('clientNeighborhood');

    if (tipo === 'retirada') {
        if (secaoEndereco) secaoEndereco.style.display = 'none';
        if (inputEndereco) {
            inputEndereco.required = false;
            if (!inputEndereco.dataset.valorAntigo) inputEndereco.dataset.valorAntigo = inputEndereco.value;
            inputEndereco.value = 'Retirada no Balcão';
        }
        if (inputBairro) {
            inputBairro.required = false;
            if (inputBairro.value && inputBairro.value !== 'Balcão') {
                inputBairro.dataset.valorAntigo = inputBairro.value;
            }
            inputBairro.value = 'Balcão';
        }
    } else {
        if (secaoEndereco) secaoEndereco.style.display = 'block';
        if (inputEndereco) {
            inputEndereco.required = true;
            inputEndereco.value = inputEndereco.dataset.valorAntigo || '';
        }
        if (inputBairro) {
            inputBairro.required = true;
            inputBairro.value = (inputBairro.dataset.valorAntigo && inputBairro.dataset.valorAntigo !== 'Balcão')
                ? inputBairro.dataset.valorAntigo
                : '';
        }
    }
    if (typeof calcularTotalGeral === 'function') calcularTotalGeral();
};

let valorFinalTotal = 0;
let taxaEntregaAtual = 0;

document.addEventListener("DOMContentLoaded", function() {
    carregarCardapioDoBanco();

    const inputQuantidade = document.getElementById('pizzaQuantity');
    const containerSabores = document.getElementById('containerSaboresDinamicos');
    const selectBebida = document.getElementById('pizzaBebida');
    const inputBairro = document.getElementById('clientNeighborhood');
    const selectPagamento = document.getElementById('paymentMethod');
    const spanTotal = document.getElementById('valorTotalExibicao'); 
    const exibicaoPix = document.getElementById('valorPixExibicao');
    const spanTaxaVisual = document.getElementById('textoTaxaEntrega');
    const spanTaxaResumo = document.getElementById('textoTaxaEntregaResumo');

    document.getElementById('btnCopiarPix')?.addEventListener('click', async () => {
        const chave = document.getElementById('chavePixTexto')?.textContent.trim() || CHAVE_PIX_PADRAO;
        try {
            await navigator.clipboard.writeText(chave);
            alert('Chave Pix copiada!');
        } catch {
            alert('Copie a chave manualmente: ' + chave);
        }
    });

    if (selectPagamento) {
        selectPagamento.addEventListener('change', verificarPix);
        verificarPix();
    }

    function popularSelectBairros() {
        if (!inputBairro || inputBairro.tagName !== 'SELECT') return;
        const valorAtual = inputBairro.value;

        inputBairro.innerHTML = `<option value="" disabled selected>Escolha o bairro...</option>`;

        Object.entries(tabelaTaxasEntrega)
            .sort((a, b) => formatarNomeBairro(a[0]).localeCompare(formatarNomeBairro(b[0]), 'pt-BR'))
            .forEach(([chave, taxa]) => {
                const opt = document.createElement('option');
                opt.value = chave;
                opt.dataset.taxa = taxa;
                opt.textContent = `${formatarNomeBairro(chave)} - R$ ${Number(taxa).toFixed(2).replace('.', ',')}`;
                inputBairro.appendChild(opt);
            });

        const optBalcao = document.createElement('option');
        optBalcao.value = 'Balcão';
        optBalcao.dataset.taxa = '0';
        optBalcao.textContent = 'Balcão (Retirada)';
        optBalcao.hidden = true;
        inputBairro.appendChild(optBalcao);

        if (valorAtual) inputBairro.value = valorAtual;
    }

    popularSelectBairros();

    window.gerarCamposDeSabores = function() {
        if (!containerSabores || !inputQuantidade) return;
        const qtd = parseInt(inputQuantidade.value) || 1;
        containerSabores.innerHTML = ''; 

        for (let i = 1; i <= qtd; i++) {
            const wrapper = document.createElement('div');
            wrapper.className = "bloco-pizza-item mb-3";
            const sufixo = qtd > 1 ? ` #${i}` : '';

            let opcoesHtml = `<option value="" data-preco="0" disabled selected>Escolha um sabor...</option>`;
            catalogoSabores.forEach(s => {
                opcoesHtml += `<option value="${s.nome}" data-preco="${s.preco}">${s.nome} - R$ ${parseFloat(s.preco).toFixed(2).replace('.', ',')}</option>`;
            });

            wrapper.innerHTML = `
                <div class="form-group">
                    <label>Tipo de Pizza${sufixo}</label>
                    <select class="form-control tipo-pizza-indiv">
                        <option value="inteira">Pizza Inteira (1 Sabor)</option>
                        <option value="meia">Meia a Meia (2 Sabores)</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Sabor da Pizza${sufixo} (Ou Sabor 1)</label>
                    <select class="form-control sabor-1" required>${opcoesHtml}</select>
                </div>
                <div class="form-group div-sabor-2" style="display: none;">
                    <label>Sabor 2 (Metade)${sufixo}</label>
                    <select class="form-control sabor-2">${opcoesHtml}</select>
                </div>
                <div class="form-group" style="margin-top: 15px;">
                    <label style="font-weight: bold; color: #555;">Borda da Pizza${sufixo}</label>
                    <select class="form-control borda-indiv" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #ccc;">
                        <option value="Sem Borda" data-preco="0">Tradicional (Sem Borda) - Grátis</option>
                        <option value="Catupiry" data-preco="15">Borda de Catupiry - R$ 15,00</option>
                        <option value="Cheddar" data-preco="15">Borda de Cheddar - R$ 15,00</option>
                        <option value="Chocolate" data-preco="15">Borda de Chocolate - R$ 15,00</option>
                        <option value="Mussarela" data-preco="20">Borda de Mussarela - R$ 20,00</option>
                    </select>
                </div>
                <hr style="margin: 15px 0; border: 0; border-top: 1px solid #ddd;">
            `;

            const selectTipo = wrapper.querySelector('.tipo-pizza-indiv');
            const divSabor2 = wrapper.querySelector('.div-sabor-2');
            const selectSabor1 = wrapper.querySelector('.sabor-1');
            const selectSabor2 = wrapper.querySelector('.sabor-2');
            const selectBordaIndiv = wrapper.querySelector('.borda-indiv');

            selectTipo.addEventListener('change', (e) => {
                divSabor2.style.display = (e.target.value === 'meia') ? 'block' : 'none';
                if (e.target.value !== 'meia') selectSabor2.selectedIndex = 0;
                calcularTotalGeral();
            });

            selectSabor1.addEventListener('change', calcularTotalGeral);
            selectSabor2.addEventListener('change', calcularTotalGeral);
            selectBordaIndiv.addEventListener('change', calcularTotalGeral);
            containerSabores.appendChild(wrapper);
        }
        calcularTotalGeral();
    }

    window.calcularTotalGeral = function() {
        let subtotalPizzas = 0;
        if (containerSabores) {
            containerSabores.querySelectorAll('.bloco-pizza-item').forEach(bloco => {
                const tipo = bloco.querySelector('.tipo-pizza-indiv')?.value || 'inteira';
                const select1 = bloco.querySelector('.sabor-1');
                const select2 = bloco.querySelector('.sabor-2');

                let preco1 = (select1 && select1.selectedIndex > 0) ? parseFloat(select1.options[select1.selectedIndex].getAttribute('data-preco')) || 0 : 0;
                if (tipo === 'meia') {
                    let preco2 = (select2 && select2.selectedIndex > 0) ? parseFloat(select2.options[select2.selectedIndex].getAttribute('data-preco')) || 0 : 0;
                    subtotalPizzas += Math.max(preco1, preco2); 
                } else {
                    subtotalPizzas += preco1;
                }
            });
        }

        let totalBordas = 0;
        document.querySelectorAll('.borda-indiv').forEach(select => {
            if (select.selectedIndex >= 0) {
                totalBordas += parseFloat(select.options[select.selectedIndex].getAttribute('data-preco')) || 0;
            }
        });

        let precoBebida = (selectBebida && selectBebida.selectedIndex > 0) ? parseFloat(selectBebida.options[selectBebida.selectedIndex].getAttribute('data-preco')) || 0 : 0;

        const tipoPedidoEl = document.querySelector('input[name="tipo_pedido"]:checked');
        const tipoPedido = tipoPedidoEl ? tipoPedidoEl.value : 'entrega';

        taxaEntregaAtual = 0;
        if (tipoPedido === 'entrega' && inputBairro && inputBairro.value && inputBairro.value !== 'Balcão') {
            const bairroSelecionado = normalizarTexto(inputBairro.value);
            if (tabelaTaxasEntrega.hasOwnProperty(bairroSelecionado)) {
                taxaEntregaAtual = tabelaTaxasEntrega[bairroSelecionado];
            }
        }

        valorFinalTotal = subtotalPizzas + totalBordas + precoBebida + taxaEntregaAtual;
        window.valorFinalTotal = valorFinalTotal;

        if (spanTotal) spanTotal.innerText = valorFinalTotal.toFixed(2).replace('.', ',');
        if (exibicaoPix) exibicaoPix.innerText = valorFinalTotal.toFixed(2).replace('.', ',');

        let textoTaxaHtml = '';
        let corTaxa = '#888';

        if (tipoPedido === 'retirada') {
            textoTaxaHtml = `Retirada no Local: <strong>Grátis (R$ 0,00)</strong>`;
            corTaxa = '#27ae60';
        } else if (taxaEntregaAtual > 0) {
            textoTaxaHtml = `Taxa de entrega: <strong>R$ ${taxaEntregaAtual.toFixed(2).replace('.', ',')}</strong>`;
            corTaxa = '#333';
        } else if (inputBairro && inputBairro.value.trim() === "") {
            textoTaxaHtml = `Selecione o bairro para calcular a taxa de entrega`;
            corTaxa = '#888';
        } else {
            textoTaxaHtml = `Taxa de entrega: <strong>Grátis / A combinar</strong>`;
            corTaxa = '#27ae60';
        }

        if (spanTaxaVisual) {
            spanTaxaVisual.innerHTML = textoTaxaHtml;
            spanTaxaVisual.style.color = corTaxa;
        }
        if (spanTaxaResumo) {
            spanTaxaResumo.innerHTML = textoTaxaHtml;
            spanTaxaResumo.style.color = corTaxa;
        }
    };

    if (inputQuantidade) inputQuantidade.addEventListener('input', gerarCamposDeSabores);
    if (selectBebida) selectBebida.addEventListener('change', calcularTotalGeral);
    if (inputBairro) inputBairro.addEventListener('change', calcularTotalGeral);
});

// Envio de Pedido, Trava do Pix e Rastreio
document.addEventListener("DOMContentLoaded", function() {
    const form = document.getElementById('pizzaOrderForm');
    const areaPix = document.getElementById('areaPix');
    const telaRastreio = document.getElementById('telaRastreio');
    const containerSabores = document.getElementById('containerSaboresDinamicos');

    function abrirTelaTravaPix(dados) {
        if (form) form.style.display = 'none';
        if (areaPix) areaPix.style.display = 'none';
        if (telaRastreio) telaRastreio.style.display = 'none';

        let modal = document.getElementById('travaPixBaratella');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'travaPixBaratella';
            modal.style.cssText = 'max-width:480px;margin:24px auto;padding:24px;background:#fff;border:2px solid #f59e0b;border-radius:16px;box-shadow:0 12px 30px rgba(0,0,0,.15);text-align:center;';
            document.body.appendChild(modal);
        }

        const chave = document.getElementById('chavePixTexto')?.textContent.trim() || CHAVE_PIX_PADRAO;
        const linkZap = montarLinkComprovanteZap(dados.numero, dados.nome, dados.valor, dados.titular);

        modal.innerHTML = `
            <p style="font-size:12px;font-weight:800;color:#b45309;text-transform:uppercase;margin:0 0 6px;">Pedido #${dados.numero} registrado</p>
            <h3 style="margin:0 0 10px;font-size:20px;color:#111;">Confirme o Pix para liberar o forno</h3>
            <p style="margin:0 0 14px;font-size:14px;color:#444;">
                Valor: <strong>R$ ${Number(dados.valor || 0).toFixed(2).replace('.', ',')}</strong><br>
                Chave: <strong id="chaveModalPix">${chave}</strong>
                ${dados.titular ? `<br>Titular informado: <strong>${dados.titular}</strong>` : ''}
            </p>
            <div style="display:flex;flex-direction:column;gap:10px;">
                <button type="button" id="btnCopiarModalPix" style="padding:12px;border-radius:10px;border:1px solid #d97706;background:#fef3c7;color:#92400e;font-weight:700;cursor:pointer;">
                    📋 Copiar Chave Pix
                </button>
                <a href="${linkZap}" target="_blank" style="padding:13px;border-radius:10px;background:#16a34a;color:#fff;text-decoration:none;font-weight:800;">
                    📲 Enviar Comprovante no WhatsApp
                </a>
                <button type="button" id="btnLiberarRastreioPix" style="padding:11px;border-radius:10px;border:none;background:#b30000;color:#fff;font-weight:700;cursor:pointer;">
                    Já enviei o comprovante → Acompanhar pedido
                </button>
            </div>
        `;

        modal.querySelector('#btnCopiarModalPix').onclick = async () => {
            try {
                await navigator.clipboard.writeText(chave);
                alert('Chave Pix copiada!');
            } catch {
                alert('Copie a chave manualmente: ' + chave);
            }
        };

        modal.querySelector('#btnLiberarRastreioPix').onclick = () => {
            localStorage.removeItem('pixPendenteBaratella');
            modal.remove();
            verificarStatusAnterior(dados.id);
        };
    }

    const pixPendenteRaw = localStorage.getItem('pixPendenteBaratella');
    const pedidoSalvo = localStorage.getItem('meuPedidoBaratella');

    if (pixPendenteRaw) {
        try {
            const dadosPix = JSON.parse(pixPendenteRaw);
            abrirTelaTravaPix(dadosPix);
        } catch {
            localStorage.removeItem('pixPendenteBaratella');
            if (pedidoSalvo) verificarStatusAnterior(pedidoSalvo);
        }
    } else if (pedidoSalvo) {
        verificarStatusAnterior(pedidoSalvo);
    }

    async function verificarStatusAnterior(id) {
        const travaEl = document.getElementById('travaPixBaratella');
        if (travaEl) travaEl.remove();
        if (form) form.style.display = 'none';
        if (areaPix) areaPix.style.display = 'none';
        if (telaRastreio) {
            telaRastreio.style.display = 'block';
            telaRastreio.style.visibility = 'visible';
            telaRastreio.style.opacity = '1';
        }

        async function sincronizarStatus() {
            const { data, error } = await supabaseClient
                .from('pedidos')
                .select('status, numero_diario, cliente_nome, forma_pagamento, valor_total, observacao')
                .eq('id', id)
                .maybeSingle();

            if (error) return;

            if (data) {
                atualizarVisualRastreio(data.status);
                const spanNumCliente = document.getElementById('numeroPedidoCliente');
                if (spanNumCliente && data.numero_diario) spanNumCliente.innerText = `#` + data.numero_diario;

                const ehPix = data.forma_pagamento && data.forma_pagamento.toLowerCase().includes('pix');
                if (ehPix && data.status !== 'concluido' && !document.getElementById('boxComprovantePix')) {
                    const titularMatch = (data.observacao || '').match(/Titular Pix:\s*([^|]+)/i);
                    const titularPix = titularMatch ? titularMatch[1].trim() : '';
                    const linkZap = montarLinkComprovanteZap(data.numero_diario || id, data.cliente_nome || '', data.valor_total || 0, titularPix);
                    const box = document.createElement('div');
                    box.id = 'boxComprovantePix';
                    box.style.cssText = 'margin-top: 20px; padding: 14px; background: #fffbeb; border: 1px solid #f59e0b; border-radius: 10px; text-align: center;';
                    box.innerHTML = `
                        <p style="font-weight: bold; color: #92400e; margin-bottom: 8px;">Pagamento via Pix — Confirme seu pedido</p>
                        <p style="font-size: 13px; color: #555; margin-bottom: 12px;">Caso ainda não tenha enviado, mande o comprovante no WhatsApp:</p>
                        <a href="${linkZap}" target="_blank" style="display: inline-block; padding: 10px 18px; background: #16a34a; color: white; text-decoration: none; border-radius: 8px; font-weight: bold;">
                            Enviar Comprovante no WhatsApp
                        </a>
                    `;
                    telaRastreio.appendChild(box);
                }

                if (data.status === 'concluido') {
                    localStorage.removeItem('meuPedidoBaratella');
                    localStorage.removeItem('pixPendenteBaratella');
                    if (window.__timerRastreioBaratela) clearInterval(window.__timerRastreioBaratela);
                    if (!document.getElementById('btnNovoPedido')) {
                        telaRastreio.innerHTML += `
                            <div style="text-align: center; margin-top: 20px;">
                                <p style="color: #10b981; font-weight: bold; margin-bottom: 10px;">O seu pedido foi entregue com sucesso! Bom apetite!</p>
                                <button id="btnNovoPedido" onclick="localStorage.removeItem('meuPedidoBaratella'); localStorage.removeItem('pixPendenteBaratella'); window.location.reload();" style="padding: 12px 24px; background: #b30000; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 16px;">Fazer Novo Pedido</button>
                            </div>
                        `;
                    }
                }
            } else {
                localStorage.removeItem('meuPedidoBaratella');
                localStorage.removeItem('pixPendenteBaratella');
                window.location.reload();
            }
        }

        await sincronizarStatus();

        supabaseClient
            .channel('rastreio-' + id)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pedidos', filter: 'id=eq.' + id }, payload => {
                const novoStatus = payload.new.status;
                atualizarVisualRastreio(novoStatus);
                const spanNumCliente = document.getElementById('numeroPedidoCliente');
                if (spanNumCliente && payload.new.numero_diario) spanNumCliente.innerText = `#` + payload.new.numero_diario;
                if (novoStatus === 'concluido') {
                    localStorage.removeItem('meuPedidoBaratella');
                    localStorage.removeItem('pixPendenteBaratella');
                    if (window.__timerRastreioBaratela) clearInterval(window.__timerRastreioBaratela);
                    if (!document.getElementById('btnNovoPedido')) {
                        telaRastreio.innerHTML += `
                            <div style="text-align: center; margin-top: 20px;">
                                <p style="color: #10b981; font-weight: bold; margin-bottom: 10px;">O seu pedido foi entregue com sucesso! Bom apetite!</p>
                                <button id="btnNovoPedido" onclick="localStorage.removeItem('meuPedidoBaratella'); localStorage.removeItem('pixPendenteBaratella'); window.location.reload();" style="padding: 12px 24px; background: #b30000; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 16px;">Fazer Novo Pedido</button>
                            </div>
                        `;
                    }
                }
            }).subscribe();

        if (window.__timerRastreioBaratela) clearInterval(window.__timerRastreioBaratela);
        window.__timerRastreioBaratela = setInterval(sincronizarStatus, 5000);
    }

    if (form) {
        form.addEventListener('submit', async function(event) {
            event.preventDefault();
            const formaPagamento = document.getElementById('paymentMethod').value;
            const ehPix = formaPagamento && formaPagamento.toLowerCase().includes('pix');

            if (ehPix) {
                const checkPix = document.getElementById('pixConfirmadoCliente');
                if (checkPix && !checkPix.checked) {
                    alert("Por favor, marque que está ciente de que o pedido só será confirmado após o envio do comprovante no WhatsApp.");
                    return;
                }
            }

            const nomeCliente = document.getElementById('clientName').value.trim();
            const telefoneCliente = document.getElementById('clientPhone')?.value.trim() || ''; 
            const quantidade = document.getElementById('pizzaQuantity').value;
            const endereco = document.getElementById('clientAddress').value.trim();
            const bairroBruto = document.getElementById('clientNeighborhood').value.trim();
            const bairro = bairroBruto === 'Balcão' ? 'Balcão' : formatarNomeBairro(bairroBruto);
            const titularPix = ehPix ? (document.getElementById('pixTitular')?.value.trim() || '') : '';
            
            let saboresArray = [];
            let bordasArray = []; 
            
            if (containerSabores) {
                containerSabores.querySelectorAll('.bloco-pizza-item').forEach((bloco, index) => {
                    const tipo = bloco.querySelector('.tipo-pizza-indiv').value;
                    const selectS1 = bloco.querySelector('.sabor-1');
                    let s1 = selectS1.options[selectS1.selectedIndex].value.split('(')[0].trim();
                    const selectBorda = bloco.querySelector('.borda-indiv');
                    const bordaIndiv = selectBorda ? selectBorda.value : 'Sem Borda';

                    if (tipo === 'meia') {
                        const selectS2 = bloco.querySelector('.sabor-2');
                        let s2 = selectS2.options[selectS2.selectedIndex].value.split('(')[0].trim();
                        saboresArray.push(`Pizza ${index+1}: Meia ${s1} / Meia ${s2}`);
                    } else {
                        saboresArray.push(`Pizza ${index+1}: ${s1}`);
                    }
                    bordasArray.push(`Pizza ${index+1}: ${bordaIndiv}`);
                });
            }
            
            const saborFinal = saboresArray.join(' | ');
            const bordaFinal = bordasArray.join(' | '); 
            const bebidaEscolhida = document.getElementById('pizzaBebida').value;
            const obsBase = document.getElementById('pizzaObservacao')?.value.trim() || '';
            const obs = titularPix
                ? `Titular Pix: ${titularPix}${obsBase ? ' | ' + obsBase : ''}`
                : (obsBase || 'Nenhuma');

            const botaoEnvio = form.querySelector('.btn-checkout');
            if(botaoEnvio) { botaoEnvio.innerHTML = "<span>Enviando...</span>"; botaoEnvio.disabled = true; }

            const dataHoje = new Date().toISOString().split('T')[0];
            const { count } = await supabaseClient.from('pedidos').select('*', { count: 'exact', head: true }).gte('created_at', dataHoje + 'T00:00:00Z');
            const proximoNumero = (count || 0) + 1;

            const { data, error } = await supabaseClient.from('pedidos').insert([{ 
                cliente_nome: nomeCliente, telefone: telefoneCliente, quantidade: quantidade, 
                sabor: saborFinal, borda: bordaFinal, bebida: bebidaEscolhida, observacao: obs,
                endereco: endereco, bairro: bairro, taxa_entrega: taxaEntregaAtual, 
                forma_pagamento: formaPagamento, valor_total: valorFinalTotal, status: 'pendente', numero_diario: proximoNumero
            }]).select();

            if (error) {
                alert("Erro ao enviar pedido. Tente novamente.");
                if(botaoEnvio) { botaoEnvio.innerHTML = "<span>Fazer Pedido</span>"; botaoEnvio.disabled = false; }
            } else {
                const pedidoId = data[0].id;
                localStorage.setItem('meuPedidoBaratella', pedidoId);

                if (ehPix) {
                    const dadosPix = {
                        id: pedidoId,
                        numero: proximoNumero,
                        nome: nomeCliente,
                        valor: valorFinalTotal,
                        titular: titularPix
                    };
                    localStorage.setItem('pixPendenteBaratella', JSON.stringify(dadosPix));
                    abrirTelaTravaPix(dadosPix);
                } else {
                    verificarStatusAnterior(pedidoId);
                }
            }
        });
    }

    function atualizarVisualRastreio(statusAtual) {
        const cores = {
            'pendente':   { id: 'status-pendente',   cor: '#f59e0b', bg: '#fef3c7' },
            'preparando': { id: 'status-preparando', cor: '#3b82f6', bg: '#eff6ff' },
            'entrega':    { id: 'status-entrega',    cor: '#8b5cf6', bg: '#f5f3ff' },
            'concluido':  { id: 'status-concluido',  cor: '#10b981', bg: '#ecfdf5' }
        };
        ['pendente', 'preparando', 'entrega', 'concluido'].forEach(s => {
            const el = document.getElementById('status-' + s);
            if(el) { el.style.borderLeft = '4px solid #ccc'; el.style.background = 'transparent'; el.style.color = '#aaa'; el.style.fontWeight = 'normal'; }
        });
        if (cores[statusAtual]) {
            const ativo = document.getElementById(cores[statusAtual].id);
            if(ativo) { ativo.style.borderLeft = `4px solid ${cores[statusAtual].cor}`; ativo.style.background = cores[statusAtual].bg; ativo.style.color = '#333'; ativo.style.fontWeight = 'bold'; }
        }
    }
});