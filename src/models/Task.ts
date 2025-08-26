import {
	Entity,
	PrimaryGeneratedColumn,
	Column,
	ManyToOne,
	OneToMany,
} from 'typeorm';
import { Workflow } from './Workflow';
import { TaskStatus } from '../workers/taskRunner';

@Entity({ name: 'tasks' })
export class Task {
	@PrimaryGeneratedColumn('uuid')
	taskId!: string;

	@Column()
	clientId!: string;

	@Column('text')
	geoJson!: string;

	@Column()
	status!: TaskStatus;

	@Column({ nullable: true, type: 'text' })
	progress?: string | null;

	@Column({ nullable: true })
	resultId?: string;

	@Column()
	taskType!: string;

	@Column({ default: 1 })
	stepNumber!: number;

	@OneToMany(() => Task, (task) => task.taskId, { nullable: true })
	dependsOn?: Task[] | null;

	@ManyToOne(() => Workflow, (workflow) => workflow.tasks)
	workflow!: Workflow;
}
