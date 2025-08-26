import { Repository } from 'typeorm';
import { Task } from '../models/Task';
import { getJobForTaskType } from '../jobs/JobFactory';
import { WorkflowStatus } from '../workflows/WorkflowFactory';
import { Workflow } from '../models/Workflow';
import { Result } from '../models/Result';

export enum TaskStatus {
	Queued = 'queued',
	InProgress = 'in_progress',
	Completed = 'completed',
	Failed = 'failed',
}

export class TaskRunner {
	constructor(private taskRepository: Repository<Task>) {}

	/**
	 * Runs the appropriate job based on the task's type, managing the task's status.
	 * @param task - The task entity that determines which job to run.
	 * @throws If the job fails, it rethrows the error.
	 */
	async run(task: Task): Promise<void> {
		await this.runJob(task);

		await this.updateWorkflowStatus(task.workflow.workflowId);
	}

	private async runJob(task: Task): Promise<Result> {
		task.status = TaskStatus.InProgress;
		task.progress = 'starting job...';
		await this.taskRepository.save(task);

		let resultOfDependencies: Result[] | undefined = undefined;
		if (task.dependsOn && task.dependsOn.length > 0) {
			resultOfDependencies = await this.runTaskDependencies(
				task.dependsOn
			);
		}

		const job = getJobForTaskType(task.taskType);

		try {
			console.log(
				`Starting job ${task.taskType} for task ${task.taskId}...`
			);
			const resultRepository =
				this.taskRepository.manager.getRepository(Result);
			const taskResult = await job.run(task, resultOfDependencies);
			console.log(
				`Job ${task.taskType} for task ${task.taskId} completed successfully.`
			);
			const result = new Result();
			result.taskId = task.taskId!;
			result.data = JSON.stringify(taskResult || {});
			await resultRepository.save(result);
			task.resultId = result.resultId!;
			task.status = TaskStatus.Completed;
			task.progress = null;
			await this.taskRepository.save(task);

			return result;
		} catch (error: any) {
			console.error(
				`Error running job ${task.taskType} for task ${task.taskId}:`,
				error
			);

			task.status = TaskStatus.Failed;
			task.progress = null;
			await this.taskRepository.save(task);

			throw error;
		}
	}

	private async runTaskDependencies(
		tasks: Task[]
	): Promise<Result[] | undefined> {
		return Promise.all(
			tasks.map(async (t) => {
				const task = await this.taskRepository.findOne({
					where: { taskId: t.taskId },
				});

				if (!task) {
					throw new Error(
						`Task with ID ${t.taskId} not found or not queued`
					);
				}

				if (task.status === TaskStatus.Completed && task.resultId) {
					const result = await this.getTaskResult(task);
					if (result) {
						return result;
					}
				}
				if (task.status === TaskStatus.InProgress) {
					// there should not be a circular dependency
					throw new Error(
						`Task with ID ${t.taskId} is already in progress`
					);
				}
				if (task.status === TaskStatus.Failed) {
					const res = new Result();
					res.data = JSON.stringify({
						error: `Task with ID ${t.taskId} has failed`,
					});
					return res;
				}

				return this.runJob(task);
			})
		);
	}

	private async getTaskResult(task: Task) {
		const resultRepository =
			this.taskRepository.manager.getRepository(Result);
		return resultRepository.findOne({
			where: { resultId: task.resultId },
		});
	}

	private async updateWorkflowStatus(workflowId: string): Promise<void> {
		const workflowRepository =
			this.taskRepository.manager.getRepository(Workflow);
		const currentWorkflow = await workflowRepository.findOne({
			where: { workflowId },
			relations: ['tasks'],
		});

		if (currentWorkflow) {
			const allCompleted = currentWorkflow.tasks.every(
				(t) => t.status === TaskStatus.Completed
			);
			const anyFailed = currentWorkflow.tasks.some(
				(t) => t.status === TaskStatus.Failed
			);

			if (anyFailed) {
				currentWorkflow.status = WorkflowStatus.Failed;
			} else if (allCompleted) {
				currentWorkflow.status = WorkflowStatus.Completed;
				currentWorkflow.finalResult =
					await this.createFinalResultForWorkflow(currentWorkflow);
			} else {
				currentWorkflow.status = WorkflowStatus.InProgress;
			}

			await workflowRepository.save(currentWorkflow);
		}
	}

	private async createFinalResultForWorkflow(
		workflow: Workflow
	): Promise<string> {
		const results = await Promise.all(
			workflow.tasks.map(async (task) => {
				if (task.status === TaskStatus.Failed) {
					return {
						taskType: task.taskType,
						result: 'Task failed - no data available',
					};
				} else if (task.status === TaskStatus.Completed) {
					return {
						taskType: task.taskType,
						result: (await this.getTaskResult(task))?.data,
					};
				}

				throw new Error(
					`Workflow is complete but task ${task.taskId} is in status: ${task.status}`
				);
			})
		);

		const finalResult = JSON.stringify(results);
		return finalResult;
	}
}
