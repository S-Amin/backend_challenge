import * as fs from 'fs';
import * as yaml from 'js-yaml';
import { DataSource } from 'typeorm';
import { Workflow } from '../models/Workflow';
import { Task } from '../models/Task';
import { TaskStatus } from '../workers/taskRunner';

export enum WorkflowStatus {
	Initial = 'initial',
	InProgress = 'in_progress',
	Completed = 'completed',
	Failed = 'failed',
}

interface WorkflowStep {
	taskType: string;
	stepNumber: number;
	dependsOn: { stepNumber: number }[];
}

interface WorkflowDefinition {
	name: string;
	steps: WorkflowStep[];
}

interface WorkflowStatusResponse {
	workflowId: string;
	status: WorkflowStatus;
	completedTasks: number;
	totalTasks: number;
}

interface WorkflowResultResponse {
	workflowId: string;
	status: WorkflowStatus;
	finalResult: string | null | undefined;
}

export class WorkflowFactory {
	constructor(private dataSource: DataSource) {}

	/**
	 * Creates a workflow by reading a YAML file and constructing the Workflow and Task entities.
	 * @param filePath - Path to the YAML file.
	 * @param clientId - Client identifier for the workflow.
	 * @param geoJson - The geoJson data string for tasks (customize as needed).
	 * @returns A promise that resolves to the created Workflow.
	 */
	async createWorkflowFromYAML(
		filePath: string,
		clientId: string,
		geoJson: string
	): Promise<Workflow> {
		const fileContent = fs.readFileSync(filePath, 'utf8');
		const workflowDef = yaml.load(fileContent) as WorkflowDefinition;
		console.log('Loaded workflow definition:', JSON.stringify(workflowDef));
		const workflowRepository = this.dataSource.getRepository(Workflow);
		const taskRepository = this.dataSource.getRepository(Task);
		const workflow = new Workflow();

		workflow.clientId = clientId;
		workflow.status = WorkflowStatus.Initial;
		workflow.finalResult = null;

		const savedWorkflow = await workflowRepository.save(workflow);

		const tasks: Task[] = workflowDef.steps.map((step) => {
			const task = new Task();
			task.clientId = clientId;
			task.geoJson = geoJson;
			task.status = TaskStatus.Queued;
			task.taskType = step.taskType;
			task.stepNumber = step.stepNumber;
			task.workflow = savedWorkflow;
			task.dependsOn = [];
			return task;
		});

		tasks.forEach((task) => {
			const dependsOn = workflowDef.steps.find(
				(s) => s.stepNumber === task.stepNumber
			)?.dependsOn;

			task.dependsOn = dependsOn?.map(
				(d) => tasks.find((t) => t.stepNumber === d.stepNumber)!
			);
		});

		await taskRepository.save(tasks);

		return savedWorkflow;
	}

	async getWorkflowStatusById(
		id: string
	): Promise<WorkflowStatusResponse | null> {
		const workflowRepository = this.dataSource.getRepository(Workflow);
		const workflow = await workflowRepository.findOne({
			where: { workflowId: id },
			relations: ['tasks'],
		});

		if (!workflow) {
			return null;
		}

		return {
			workflowId: workflow.workflowId,
			status: workflow.status,
			completedTasks: workflow.tasks?.filter(
				(task) => task.status === TaskStatus.Completed
			).length,
			totalTasks: workflow.tasks?.length,
		};
	}

	async getWorkflowResultById(
		id: string
	): Promise<WorkflowResultResponse | null> {
		const workflowRepository = this.dataSource.getRepository(Workflow);
		const workflow = await workflowRepository.findOne({
			where: { workflowId: id },
		});

		if (!workflow) {
			return null;
		}

		if (workflow.status !== 'completed') {
			return {
				workflowId: workflow.workflowId,
				status: workflow.status,
				finalResult: null,
			};
		}

		return {
			workflowId: workflow.workflowId,
			status: workflow.status,
			finalResult: workflow.finalResult,
		};
	}
}
