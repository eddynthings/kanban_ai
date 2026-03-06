import click
from src.diagram-generator.config import DiagramConfig
from src.diagram-generator.plantuml_generator import PlantUMLGenerator
from src.diagram-generator.mermaid_generator import MermaidGenerator

@click.command()
@click.option('--diagram-type', type=click.Choice(['component', 'sequence', 'flow', 'data_flow']), required=True)
@click.option('--source-path', type=click.Path(exists=True, file_okay=False, dir_okay=True), required=True)
@click.option('--output-format', type=click.Choice(['png', 'svg', 'pdf']), default='png')
def generate_diagram(diagram_type, source_path, output_format):
    config = DiagramConfig(diagram_type, source_path, output_format)
    if not config.validate():
        click.echo('Invalid configuration. Please check your input.')
        return

    if diagram_type in ['component', 'sequence']:
        generator = PlantUMLGenerator(config)
    elif diagram_type in ['flow', 'data_flow']:
        generator = MermaidGenerator(config)
    else:
        click.echo('Unsupported diagram type.')
        return

    generator.generate()
    click.echo('Diagram generated successfully.')

if __name__ == '__main__':
    generate_diagram()