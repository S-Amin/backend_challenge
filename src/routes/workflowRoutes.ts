import { Router } from 'express';
import { AppDataSource } from '../data-source';
import { WorkflowFactory } from '../workflows/WorkflowFactory'; // Create a folder for factories if you prefer
import path from 'path';

const router = Router();
const workflowFactory = new WorkflowFactory(AppDataSource);

router.get('/:id/status', async (req, res) => {
	const { id } = req.params;

	try {
		const workflow = await workflowFactory.getWorkflowStatusById(id);
		if (!workflow) {
			res.status(404).json({ message: 'Workflow not found' });
			return;
		}

		res.status(200).json(workflow);
	} catch (error: any) {
		console.error('Error fetching workflow status:', error);
		res.status(500).json({ message: 'Failed to fetch workflow status' });
	}
});

router.get('/:id/result', async (req, res) => {
	const { id } = req.params;

	try {
		const workflow = await workflowFactory.getWorkflowResultById(id);
		if (!workflow) {
			res.status(404).json({ message: 'Workflow not found' });
			return;
		}

		if (!workflow.finalResult) {
			res.status(400).json({ message: 'Workflow is not completed' });
			return;
		}

		res.status(200).json(workflow);
	} catch (error: any) {
		console.error('Error fetching workflow status:', error);
		res.status(500).json({ message: 'Failed to fetch workflow status' });
	}
});

export default router;
