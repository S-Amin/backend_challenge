import { Job } from './Job';
import { Task } from '../models/Task';
import { Feature, Polygon } from 'geojson';
import * as turf from '@turf/turf';

export class PolygonAreaJob implements Job {
	async run(task: Task): Promise<string> {
		console.log(
			`Running Polygon area calculation for task ${task.taskId}...`
		);

		const inputGeometry: Feature<Polygon> = JSON.parse(task.geoJson);
		if (inputGeometry.geometry.type !== 'Polygon') {
			throw new Error('Invalid geometry type');
		}
		if (inputGeometry.geometry.coordinates.length === 0) {
			throw new Error('Empty coordinates');
		}

		const polygon = turf.polygon(inputGeometry.geometry.coordinates);
		const area = turf.area(polygon);

		return area.toString();
	}
}
