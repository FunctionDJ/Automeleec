import type { State, Station } from "../state";
import crypto from "node:crypto";

const rand = () => crypto.randomBytes(16).toString("hex");

const makeState = (): typeof State.infer => ({
	stations: [1, 2, 3, 4].map((startggStationNumber): typeof Station.infer => ({
		bestOf: 5,
		startggStationNumber,
		commentators: rand(),
		highlighted: false,
		mode: "startgg",
		basicTextOverride: "",
		entrantOverride: {
			entrantA: {
				player1: {
					tag: rand(),
					pronouns: rand(),
					character: null,
				},
				player2: null,
				score: null,
			},
			entrantB: {
				player1: {
					tag: rand(),
					pronouns: rand(),
					character: null,
				},
				player2: null,
				score: null,
			},
		},
		currentSet: null,
		upcomingSets: [],
		ports: [null, null, null, null],
		slippi: {
			ip: rand(),
			port: 51441,
			shouldReportSetOnGameEnd: false,
			slippiState: { status: "disconnected" },
		},
	})),
	centerText: "",
	startggStreamQueueIdToTrack: null,
	startggTournamentId: null,
	startggTournamentSlug: null,
});

setInterval(() => {
	const newState = JSON.stringify(makeState());
	void Bun.write("state.json", new Blob([newState]));
}, 300);
