import { DiagramConfig } from './config';
import { exportDiagramToFile } from './utils';

class PlantUMLGenerator {
  private config: DiagramConfig;

  constructor(config: DiagramConfig) {
    this.config = config;
  }

  generateComponentDiagram(components: any[]): string {
    let plantUMLCode = '@startuml\n';

    for (const component of components) {
      plantUMLCode += `component ${component.name} {\n`;
      for (const method of component.methods) {
        plantUMLCode += `  ${method.name}()\n`;
      }
      plantUMLCode += '}\n';
    }

    plantUMLCode += '@enduml';
    return plantUMLCode;
  }

  generateSequenceDiagram(interactions: any[]): string {
    let plantUMLCode = '@startuml\n';

    for (const interaction of interactions) {
      plantUMLCode += `${interaction.source} -> ${interaction.target}: ${interaction.message}\n`;
    }

    plantUMLCode += '@enduml';
    return plantUMLCode;
  }

  generate(): void {
    let plantUMLCode: string;
    switch (this.config.diagram_type) {
      case 'component':
        plantUMLCode = this.generateComponentDiagram([
          { name: 'Component1', methods: [{ name: 'method1' }, { name: 'method2' }] },
          { name: 'Component2', methods: [{ name: 'method3' }, { name: 'method4' }] },
        ]);
        break;
      case 'sequence':
        plantUMLCode = this.generateSequenceDiagram([
          { source: 'Client', target: 'Server', message: 'request()' },
          { source: 'Server', target: 'Database', message: 'query()' },
          { source: 'Database', target: 'Server', message: 'result()' },
          { source: 'Server', target: 'Client', message: 'response()' },
        ]);
        break;
      default:
        throw new Error('Unsupported diagram type');
    }

    exportDiagramToFile(plantUMLCode, this.config.source_path, this.config.output_format);
  }
}

export { PlantUMLGenerator };