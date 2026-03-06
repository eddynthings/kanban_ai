import os
from src.diagram-generator.config import DiagramConfig
from src.diagram-generator.plantuml_generator import PlantUMLGenerator
from src.diagram-generator.mermaid_generator import MermaidGenerator

def test_plantuml_component_diagram():
    config = DiagramConfig(
        diagram_type='component',
        source_path=os.path.join('tests', 'test_output'),
        output_format='png'
    )
    generator = PlantUMLGenerator(config)
    generator.generate()
    assert os.path.exists(os.path.join('tests', 'test_output', 'diagram.png'))

def test_plantuml_sequence_diagram():
    config = DiagramConfig(
        diagram_type='sequence',
        source_path=os.path.join('tests', 'test_output'),
        output_format='png'
    )
    generator = PlantUMLGenerator(config)
    generator.generate()
    assert os.path.exists(os.path.join('tests', 'test_output', 'diagram.png'))

def test_mermaid_flow_diagram():
    config = DiagramConfig(
        diagram_type='flow',
        source_path=os.path.join('tests', 'test_output'),
        output_format='png'
    )
    generator = MermaidGenerator(config)
    generator.generate()
    assert os.path.exists(os.path.join('tests', 'test_output', 'diagram.png'))

def test_mermaid_data_flow_diagram():
    config = DiagramConfig(
        diagram_type='data_flow',
        source_path=os.path.join('tests', 'test_output'),
        output_format='png'
    )
    generator = MermaidGenerator(config)
    generator.generate()
    assert os.path.exists(os.path.join('tests', 'test_output', 'diagram.png'))