import { NodeRegistry } from './nodeRegistry';
import { ParamMappingRule, ParserNode, ComfyTraversableParam, ComfyNodeDataType, NodeDefinition, WorkflowFacts } from './types';

type NodeLink = [string, number];
type Graph = Record<string, ParserNode>;

interface TraversalState {
  targetParam: ComfyTraversableParam | 'generic';
  expectedType: ComfyNodeDataType;
  visitedLinks: Set<string>;
  promptInstructions?: Set<string>;
}

function readScalarControlValue(node: ParserNode | null | undefined): unknown {
  if (!node) return undefined;

  for (const key of ['value', 'select', 'int']) {
    const value = node.inputs?.[key];
    if (value !== undefined && !Array.isArray(value)) {
      return value;
    }
  }

  const nodeDef = NodeRegistry[node.class_type];
  const preferredWidgetIndex = nodeDef?.widget_order?.findIndex((key) =>
    key === 'value' || key === 'select' || key === 'int'
  ) ?? -1;
  if (preferredWidgetIndex >= 0 && node.widgets_values?.[preferredWidgetIndex] !== undefined) {
    return node.widgets_values[preferredWidgetIndex];
  }

  const namedWidget = node.widgets_values?.find((widget) =>
    widget && typeof widget === 'object' && ['value', 'select', 'int'].includes(widget.name)
  );
  if (namedWidget && typeof namedWidget === 'object') {
    return namedWidget.value;
  }

  return undefined;
}

function resolveRoutingControlValue(
  currentNode: ParserNode,
  controlInputName: string,
  state: TraversalState,
  graph: Graph,
): unknown {
  const controlInput = currentNode.inputs?.[controlInputName];

  if (Array.isArray(controlInput)) {
    const controlNode = graph[String(controlInput[0])];
    const scalarValue = readScalarControlValue(controlNode);
    if (scalarValue !== undefined) {
      return scalarValue;
    }

    const controlState = { ...createInitialState('steps'), visitedLinks: state.visitedLinks };
    return traverseFromLink(controlInput as NodeLink, controlState, graph, []);
  }

  if (controlInput !== undefined) {
    return controlInput;
  }

  return readScalarControlValue(currentNode);
}

function resolveConditionalRouteInputName(
  currentNode: ParserNode,
  state: TraversalState,
  graph: Graph,
): string | undefined {
  const routingRule = NodeRegistry[currentNode.class_type]?.conditional_routing;
  if (!routingRule) return undefined;

  const controlValue = resolveRoutingControlValue(currentNode, routingRule.control_input, state, graph);
  if (controlValue == null) return undefined;

  const routeKey = String(controlValue).toLowerCase();
  return routingRule.routes?.[routeKey]
    ?? (routingRule.dynamic_input_prefix
      ? `${routingRule.dynamic_input_prefix}${controlValue}`
      : undefined);
}

function getTraversableInputLinks(
  currentNode: ParserNode,
  state: TraversalState,
  graph: Graph,
): NodeLink[] {
  const nodeDef = NodeRegistry[currentNode.class_type];
  if (nodeDef?.roles.includes('ROUTING') && nodeDef.conditional_routing) {
    const selectedInputName = resolveConditionalRouteInputName(currentNode, state, graph);
    const selectedInput = selectedInputName ? currentNode.inputs[selectedInputName] : undefined;
    return Array.isArray(selectedInput) && selectedInput.length === 2
      ? [selectedInput as NodeLink]
      : [];
  }

  const links: NodeLink[] = [];
  for (const input of Object.values(currentNode.inputs)) {
    if (Array.isArray(input) && input.length === 2) {
      links.push(input as NodeLink);
    }
  }
  return links;
}

export function collectActiveNodeIds(args: { startNode: ParserNode, graph: Graph }): Set<string> {
  const activeNodeIds = new Set<string>();
  const routingState = createInitialState('lora');

  const visit = (currentNode: ParserNode | null | undefined) => {
    if (!currentNode || activeNodeIds.has(currentNode.id)) return;
    if (currentNode.mode === 2 || currentNode.mode === 4) return;

    activeNodeIds.add(currentNode.id);
    for (const inputLink of getTraversableInputLinks(currentNode, routingState, args.graph)) {
      const [sourceNodeId] = inputLink;
      let nextNode = args.graph[sourceNodeId];
      if (!nextNode && sourceNodeId.includes(':')) {
        nextNode = args.graph[sourceNodeId.split(':')[0]];
      }
      visit(nextNode);
    }
  };

  visit(args.startNode);
  return activeNodeIds;
}

// Helper para criar o estado inicial da travessia
function createInitialState(param: ComfyTraversableParam): TraversalState {
    let expectedType: ComfyNodeDataType = 'ANY';
    // Mapeia o parâmetro para um tipo de dado inicial para guiar a busca
    switch (param) {
        case 'prompt': case 'negativePrompt': expectedType = 'CONDITIONING'; break;
        case 'model': case 'lora': expectedType = 'MODEL'; break;
        case 'vae': expectedType = 'VAE'; break;
        case 'seed': case 'steps': case 'width': case 'height': expectedType = 'INT'; break;
        case 'cfg': case 'denoise': expectedType = 'FLOAT'; break;
        case 'sampler_name': expectedType = 'SAMPLER'; break;
        case 'scheduler': expectedType = 'SCHEDULER'; break;
    }
    return { targetParam: param, expectedType, visitedLinks: new Set() };
}

/**
 * Função central, recursiva, que navega o grafo para trás.
 * @param currentNode O nó sendo inspecionado atualmente.
 * @param state O estado da travessia (o que está sendo procurado).
 * @param graph O grafo completo do workflow.
 * @param accumulator Usado para coletar múltiplos valores (ex: LoRAs).
 * @returns O valor resolvido ou o acumulador.
 */
function traverse(
  currentNode: ParserNode | null | undefined,
  state: TraversalState,
  graph: Graph,
  accumulator: any[]
): any {
  // Handle null or undefined node
  if (!currentNode) {
    return state.targetParam === 'lora' ? accumulator : null;
  }

  // 1. Consciência de Estado: Ignora nós silenciados ("muted")
  if (currentNode.mode === 2 || currentNode.mode === 4) {
    return state.targetParam === 'lora' ? accumulator : null;
  }

  const nodeDef = NodeRegistry[currentNode.class_type];
  if (!nodeDef) {
    return state.targetParam === 'lora' ? accumulator : null; // Nó desconhecido
  }

  // 2. Extração de Parâmetro (Caso Base ou Rastreamento)
  const paramRule = state.targetParam !== 'generic' ? nodeDef.param_mapping?.[state.targetParam] : undefined;
  if (paramRule) {
    const value = extractValue(currentNode, paramRule, state, graph, accumulator);
    if (state.targetParam === 'lora') {
      if (value) accumulator.push(...(Array.isArray(value) ? value : [value]));
      // Para LoRA, a travessia continua pelo caminho do modelo
    } else if (value !== null) {
      return value; // Valor encontrado, termina a busca para este parâmetro
    }
  }

  // 3. Roteamento Dinâmico (Problema do "Switch")
  if (nodeDef.roles.includes('ROUTING') && nodeDef.conditional_routing) {
    const selectedInputName = resolveConditionalRouteInputName(currentNode, state, graph);
    if (selectedInputName) {
      const targetLink = currentNode.inputs[selectedInputName];
      if (targetLink && Array.isArray(targetLink)) {
        return traverseFromLink(targetLink as NodeLink, state, graph, accumulator);
      }
      if (targetLink !== undefined) {
        return targetLink;
      }
    }
    return state.targetParam === 'lora' ? accumulator : null; // Rota dinâmica não encontrada
  }

  // 4. Travessia Estática (PASS_THROUGH / TRANSFORM)
  if (nodeDef.roles.includes('PASS_THROUGH') || nodeDef.roles.includes('TRANSFORM')) {
    let matchedTypedInput = false;

    // Procura por entradas que correspondam ao tipo de dado esperado para continuar a cadeia
    for (const inputName in nodeDef.inputs) {
      const inputDef = nodeDef.inputs[inputName];
      if (inputDef.type === state.expectedType || inputDef.type === 'ANY') {
        const inputLink = currentNode.inputs[inputName];
        if (inputLink && Array.isArray(inputLink)) {
           matchedTypedInput = true;
           const result = traverseFromLink(inputLink as NodeLink, state, graph, accumulator);
           // Retorna o primeiro resultado encontrado, a menos que esteja acumulando LoRAs
           if (state.targetParam !== 'lora' && result !== null) {
               return result;
           }
        }
      }
    }

    // Some terminal/output chains expose IMAGE/LATENT links before the sampler
    // that owns prompt/model/sampling facts. If no typed route exists, keep
    // walking upstream through connected inputs until a known fact node is found.
    if (!matchedTypedInput) {
      for (const inputName in currentNode.inputs) {
        const inputLink = currentNode.inputs[inputName];
        if (inputLink && Array.isArray(inputLink)) {
          const result = traverseFromLink(inputLink as NodeLink, state, graph, accumulator);
          if (state.targetParam !== 'lora' && result !== null) {
            return result;
          }
        }
      }
    }
  }

  // 5. Fim do Caminho
  return state.targetParam === 'lora' ? accumulator : null;
}

/**
 * Extrai um valor de um nó com base numa regra, podendo iniciar uma sub-travessia.
 */
function extractValue(node: ParserNode, rule: ParamMappingRule, state: TraversalState, graph: Graph, accumulator: any[]): any {
    if (rule.source === 'widget') {
        const nodeDef = NodeRegistry[node.class_type];
        
        // 1️⃣ Tenta via widget_order index
        const widgetIndex = nodeDef?.widget_order?.indexOf(rule.key) ?? -1;
        if (widgetIndex !== -1 && node.widgets_values?.[widgetIndex] !== undefined) {
            return node.widgets_values[widgetIndex];
        }
        
        // 2️⃣ FALLBACK: Tenta ler diretamente de inputs (workflows sem UI)
        if (!node.widgets_values || node.widgets_values.length === 0) {
            const inputValue = node.inputs?.[rule.key];
            if (inputValue !== undefined) {
                // Se é um valor direto (não link), retorna
                if (!Array.isArray(inputValue)) {
                    return inputValue;
                }
                // Se é um link, segue ele
                if (Array.isArray(inputValue) && inputValue.length === 2) {
                    return traverseFromLink(inputValue as NodeLink, state, graph, accumulator);
                }
            }
        }
        
        // 3️⃣ FALLBACK FINAL: Procura em inputs por nome similar
        const inputValue = node.inputs?.[rule.key];
        if (inputValue !== undefined && !Array.isArray(inputValue)) {
            return inputValue;
        }
        
        return undefined;
    }
    
    if (rule.source === 'input') {
        const value = node.inputs?.[rule.key];
        
        // Se é um link, segue ele
        if (Array.isArray(value) && value.length === 2) {
            return traverseFromLink(value as NodeLink, state, graph, accumulator);
        }
        
        // Se é valor direto, retorna
        return value;
    }
    
    if (rule.source === 'custom_extractor') {
        return rule.extractor(node, state, graph, traverseFromLink);
    }
    
    if (rule.source === 'trace') {
        const inputLink = node.inputs[rule.input];
        if (inputLink && Array.isArray(inputLink)) {
            return traverseFromLink(inputLink as NodeLink, state, graph, accumulator);
        }
    }
    
    return null;
}


/**
 * Continua a travessia a partir de um link de entrada, evitando ciclos.
 */
function traverseFromLink(link: NodeLink, state: TraversalState, graph: Graph, accumulator: any[]): any {
    const [sourceNodeId, sourceOutputSlot] = link;
    const linkId = `${sourceNodeId}:${sourceOutputSlot}`;

    if (state.visitedLinks.has(linkId)) return null; // Ciclo detectado

    const nextNode = graph[sourceNodeId];
    if (!nextNode) return null;

    const newState: TraversalState = {
        ...state,
        visitedLinks: new Set(state.visitedLinks).add(linkId),
    };

    return traverse(nextNode, newState, graph, accumulator);
}

// --- Funções de Ponto de Entrada ---

/**
 * Coleta todos os valores encontrados para um parâmetro, explorando todos os caminhos possíveis.
 */
function collectAllValues(startNode: ParserNode, state: TraversalState, graph: Graph): any[] {
    const values: any[] = [];
    collectValuesRecursive(startNode, state, graph, values, new Set());
    return values;
}

function collectValuesRecursive(
    currentNode: ParserNode, 
    state: TraversalState, 
    graph: Graph, 
    values: any[], 
    visited: Set<string>
): void {
    // Evita ciclos
    if (visited.has(currentNode.id)) return;
    visited.add(currentNode.id);

    // 1. Consciência de Estado: Ignora nós silenciados
    if (currentNode.mode === 2 || currentNode.mode === 4) {
        return;
    }

    const nodeDef = NodeRegistry[currentNode.class_type];
    if (!nodeDef) return;

    // 2. Extração de Parâmetro
    const paramRule = state.targetParam !== 'generic' ? nodeDef.param_mapping?.[state.targetParam] : undefined;
    if (paramRule) {
        const value = extractValue(currentNode, paramRule, state, graph, []);
        if (value !== null && value !== undefined) {
            values.push(value);
        }
    }

    // 3. Continua a exploração para todos os caminhos possíveis
    for (const inputLink of getTraversableInputLinks(currentNode, state, graph)) {
        const [sourceNodeId] = inputLink;
        const nextNode = graph[sourceNodeId];
        if (nextNode) {
            collectValuesRecursive(nextNode, state, graph, values, visited);
        }
    }
}

/**
 * Seleciona o melhor valor de prompt entre múltiplas opções.
 */
function selectBestPromptValue(values: any[], paramType: ComfyTraversableParam): any {
    if (values.length === 0) return null;
    if (values.length === 1) return values[0];

    // Filtra valores válidos (não vazios, não nulos)
    const validValues = values.filter(v => 
        v !== null && 
        v !== undefined && 
        v !== '' && 
        (!Array.isArray(v) || v.length > 0)
    );

    if (validValues.length === 0) return null;
    if (validValues.length === 1) return validValues[0];

    // Para prompts, prefere o mais longo e informativo
    return validValues.reduce((best, current) => {
        const bestStr = String(best || '').trim();
        const currentStr = String(current || '').trim();
        
        // Prefere prompts não vazios
        if (!bestStr && currentStr) return current;
        if (!currentStr) return best;
        
        // Prefere o mais longo
        if (currentStr.length > bestStr.length) return current;
        
        return best;
    });
}

export function resolve(args: { startNode: ParserNode, param: ComfyTraversableParam, graph: Graph, promptInstructions?: Set<string> }): any {
    const initialState = { ...createInitialState(args.param), promptInstructions: args.promptInstructions };

    // Check if this parameter needs accumulation across multiple nodes
    const needsAccumulation = checkIfParamNeedsAccumulation(args.startNode, args.param, args.graph);

    if (needsAccumulation) {
        // Collect values from ALL nodes in the path (used for LoRAs, multiple prompts, etc.)
        const allValues: any[] = [];
        const visited = new Set<string>();

        // Função recursiva para coletar valores
        const collectValues = (currentNode: ParserNode) => {
            if (visited.has(currentNode.id)) return;
            visited.add(currentNode.id);

            // Ignora nós silenciados
            if (currentNode.mode === 2 || currentNode.mode === 4) return;

            const nodeDef = NodeRegistry[currentNode.class_type];
            if (!nodeDef) return;

            // Extrai valor deste nó
            const paramRule = nodeDef.param_mapping?.[args.param];
            if (paramRule) {
                const value = extractValue(currentNode, paramRule, initialState, args.graph, []);
                if (Array.isArray(value)) {
                    allValues.push(...value.filter(v => v && v !== 'None'));
                } else if (value && value !== 'None') {
                    allValues.push(value);
                }
            }

            // Continua explorando inputs
            for (const inputLink of getTraversableInputLinks(currentNode, initialState, args.graph)) {
                const [sourceNodeId] = inputLink;
                let nextNode = args.graph[sourceNodeId];

                // Suporte para grouped nodes: keep exact prefixed ids (for example "98:17")
                // when present, and only fall back to the parent node if the exact child is absent.
                if (!nextNode && sourceNodeId.includes(':')) {
                    const parentId = sourceNodeId.split(':')[0];
                    nextNode = args.graph[parentId];
                }

                if (nextNode) {
                    collectValues(nextNode);
                }
            }
        };

        collectValues(args.startNode);

        // Remove duplicatas mantendo ordem
        const uniqueValues = Array.from(new Set(allValues));
        return uniqueValues.length > 0 ? uniqueValues : [];
    }

    // Para outros parâmetros, usa traversal simples
    return traverse(args.startNode, initialState, args.graph, []);
}

/**
 * Check if a parameter needs accumulation based on its param_mapping rules.
 * This is a generic approach that replaces hardcoded checks for specific params.
 */
function checkIfParamNeedsAccumulation(startNode: ParserNode | null, param: ComfyTraversableParam, graph: Graph): boolean {
    // Handle null or undefined startNode
    if (!startNode) return false;

    // Check if any node in the graph has this param with accumulate: true
    const visited = new Set<string>();
    const accumulationState = createInitialState(param);

    const check = (currentNode: ParserNode | null | undefined): boolean => {
        if (!currentNode) return false;
        if (visited.has(currentNode.id)) return false;
        visited.add(currentNode.id);

        const nodeDef = NodeRegistry[currentNode.class_type];
        if (!nodeDef) return false;

        const paramRule = nodeDef.param_mapping?.[param];
        if (paramRule && 'accumulate' in paramRule && paramRule.accumulate) {
            return true;
        }

        // Check connected nodes
        for (const inputLink of getTraversableInputLinks(currentNode, accumulationState, graph)) {
            const [sourceNodeId] = inputLink;
            let nextNode = graph[sourceNodeId];

            // Keep exact prefixed ids (for example "98:17") when present, and only
            // fall back to the parent node if the exact child is absent.
            if (!nextNode && sourceNodeId.includes(':')) {
                const parentId = sourceNodeId.split(':')[0];
                nextNode = graph[parentId];
            }

            if (nextNode && check(nextNode)) {
                return true;
            }
        }

        return false;
    };

    return check(startNode);
}

export function resolveAll(args: { startNode: ParserNode, params: ComfyTraversableParam[], graph: Graph }): Record<string, any> {
    const results: Record<string, any> = {};
    for (const param of args.params) {
        results[param] = resolve({ ...args, param });
    }
    return results;
}

/**
 * Resolves workflow facts from a graph into a structured format.
 * This separates "data extraction" from "presentation logic".
 *
 * @param args.startNode - The terminal node to start traversal from (usually a SINK like SaveImage, KSampler)
 * @param args.graph - The complete workflow graph
 * @returns Structured facts about the workflow
 */
export function resolveFacts(args: { startNode: ParserNode, graph: Graph }): WorkflowFacts {
    // Resolve all individual parameters
    const prompt = resolve({ ...args, param: 'prompt' });
    const negativePrompt = resolve({ ...args, param: 'negativePrompt' });
    const model = resolve({ ...args, param: 'model' });
    const vae = resolve({ ...args, param: 'vae' });
    const lorasRaw = resolve({ ...args, param: 'lora' });
    const seed = resolve({ ...args, param: 'seed' });
    const steps = resolve({ ...args, param: 'steps' });
    const cfg = resolve({ ...args, param: 'cfg' });
    const sampler_name = resolve({ ...args, param: 'sampler_name' });
    const scheduler = resolve({ ...args, param: 'scheduler' });
    const denoise = resolve({ ...args, param: 'denoise' });
    const width = resolve({ ...args, param: 'width' });
    const height = resolve({ ...args, param: 'height' });

    // Transform loras array into structured format
    const loras = Array.isArray(lorasRaw)
        ? lorasRaw.map(name => ({ name: String(name) }))
        : lorasRaw
            ? [{ name: String(lorasRaw) }]
            : [];

    // Build structured facts object
    return {
        prompts: {
            positive: prompt ? String(prompt) : null,
            negative: negativePrompt ? String(negativePrompt) : null,
        },
        model: {
            base: model ? String(model) : null,
            vae: vae ? String(vae) : null,
        },
        loras,
        sampling: {
            seed: seed !== null && seed !== undefined ? Number(seed) : null,
            steps: steps !== null && steps !== undefined ? Number(steps) : null,
            cfg: cfg !== null && cfg !== undefined ? Number(cfg) : null,
            sampler_name: sampler_name ? String(sampler_name) : null,
            scheduler: scheduler ? String(scheduler) : null,
            denoise: denoise !== null && denoise !== undefined ? Number(denoise) : null,
        },
        dimensions: {
            width: width !== null && width !== undefined ? Number(width) : null,
            height: height !== null && height !== undefined ? Number(height) : null,
        }
    };
}

