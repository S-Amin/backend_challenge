import { Result } from '../models/Result';
import { Task } from '../models/Task';
import { Job } from './Job';

export class ReportGenerationJob implements Job {
	async run(
		task: Task,
		resultOfDependencies: Result[] | undefined
	): Promise<string> {
		console.log(`Running report generation for task ${task.taskId}...`);
		// I didn't quite understand this task's requirements. Since in that task didn't mentions about changing the Job implementation
		// I will keep the implementation as is. But then I don't have access to repo and other services.
		return '';
	}
}
